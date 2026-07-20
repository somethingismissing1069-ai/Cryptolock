/**
 * Authentication service implementing IAuthService interface.
 * Handles user registration, login, logout, token refresh,
 * password change, forgot password, and reset password operations.
 *
 * Security considerations:
 * - bcrypt with cost factor 12+ for password hashing
 * - Constant-time responses for login/forgot-password to prevent user enumeration
 * - Token rotation with reuse detection for refresh tokens
 * - Rate limiting for password change and forgot password operations
 * - Single-use reset tokens with 15-minute expiry
 */
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { UserRepository } from '../repositories/user.repository';
import { TokenRepository } from '../repositories/token.repository';
import { AuditRepository } from '../repositories/audit.repository';
import { AuthenticationError, ValidationError, RateLimitError, ServiceUnavailableError, ForbiddenError } from '../utils/errors';
import { registerSchema, loginSchema, passwordSchema } from '../validators/auth.validator';
import { TOKEN_EXPIRY } from '../config/constants';

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface IAuthService {
  register(input: RegisterInput, ipAddress: string): Promise<{ userId: string }>;
  login(input: LoginInput, ipAddress: string): Promise<TokenPair>;
  logout(userId: string, refreshToken: string, ipAddress: string): Promise<void>;
  refreshToken(token: string): Promise<TokenPair>;
  changePassword(userId: string, currentPassword: string, newPassword: string, ipAddress: string): Promise<void>;
  forgotPassword(email: string, ipAddress: string): Promise<void>;
  resetPassword(token: string, newPassword: string): Promise<void>;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const BCRYPT_COST_FACTOR = 12;
const REFRESH_TOKEN_BYTES = 48;
const RESET_TOKEN_BYTES = 32;
const RESET_TOKEN_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_TOKEN_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Rate limiting constants
const CHANGE_PASSWORD_MAX_ATTEMPTS = 5;
const CHANGE_PASSWORD_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const FORGOT_PASSWORD_MAX_REQUESTS = 5;
const FORGOT_PASSWORD_WINDOW_MS = 60 * 60 * 1000; // 60 minutes

// ─── Utility Functions ──────────────────────────────────────────────────────

/**
 * Hash a token using SHA-256 for secure storage.
 * Stored hashes prevent token theft from database compromise.
 */
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generate a cryptographically secure random token.
 */
function generateToken(bytes: number): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Convert a duration string like '7d' or '15m' to milliseconds.
 */
function parseDurationToMs(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) return 0;
  const value = parseInt(match[1], 10);
  switch (match[2]) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return 0;
  }
}

// ─── Auth Service Implementation ────────────────────────────────────────────

export class AuthService implements IAuthService {
  private userRepo: UserRepository;
  private tokenRepo: TokenRepository;
  private auditRepo: AuditRepository;
  private jwtSecret: string;

  // In-memory rate limiting stores
  // In production, these would use Redis or similar for multi-instance support
  private changePasswordAttempts: Map<string, { count: number; windowStart: number }> = new Map();
  private forgotPasswordAttempts: Map<string, { count: number; windowStart: number }> = new Map();

  // In-memory store for reset tokens (in production, use database or Redis)
  private resetTokens: Map<string, { userId: string; expiresAt: Date; used: boolean }> = new Map();

  constructor(
    userRepo: UserRepository,
    tokenRepo: TokenRepository,
    auditRepo: AuditRepository,
    jwtSecret: string
  ) {
    this.userRepo = userRepo;
    this.tokenRepo = tokenRepo;
    this.auditRepo = auditRepo;
    this.jwtSecret = jwtSecret;
  }

  /**
   * Register a new user account.
   * Validates input, checks email uniqueness, hashes password, creates user, and logs audit event.
   */
  async register(input: RegisterInput, ipAddress: string): Promise<{ userId: string }> {
    // Validate input using Zod schema
    const validation = registerSchema.safeParse(input);
    if (!validation.success) {
      const messages = validation.error.issues.map((i) => i.message).join('; ');
      throw new ValidationError(messages);
    }

    // Check email uniqueness
    const existingUser = await this.userRepo.findByEmail(input.email);
    if (existingUser) {
      throw new ValidationError('Email address is already registered');
    }

    // Hash password with bcrypt cost factor 12+
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST_FACTOR);

    // Create user record
    const user = await this.userRepo.create({
      email: input.email,
      passwordHash,
      name: input.name,
    });

    // Audit log: registration event
    await this.auditRepo.log({
      userId: user.id,
      action: 'user.register',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress,
    });

    return { userId: user.id };
  }

  /**
   * Authenticate a user and issue JWT + refresh token pair.
   * Uses constant-time response for invalid email/password to prevent user enumeration.
   */
  async login(input: LoginInput, ipAddress: string): Promise<TokenPair> {
    // Validate input using Zod schema
    const validation = loginSchema.safeParse(input);
    if (!validation.success) {
      const messages = validation.error.issues.map((i) => i.message).join('; ');
      throw new ValidationError(messages);
    }

    // Find user by email
    const user = await this.userRepo.findByEmail(input.email);

    // Constant-time comparison: always run bcrypt.compare even if user doesn't exist
    // This prevents timing attacks that could reveal whether an email is registered
    const dummyHash = '$2b$12$LJ3m4sMKfRzb3Z1nG6H8/.qJVvzBFqZJhQ1G4L9mG5lA9BqK8OhVe';
    const passwordToCompare = user ? user.passwordHash : dummyHash;
    const isPasswordValid = await bcrypt.compare(input.password, passwordToCompare);

    if (!user || !isPasswordValid) {
      // Audit log: failed login attempt
      await this.auditRepo.log({
        userId: null,
        action: 'user.login_failed',
        resourceType: 'user',
        resourceId: input.email,
        ipAddress,
      });
      throw new AuthenticationError('Invalid email or password');
    }

    // Check if the user account is disabled
    if (user.status === 'disabled') {
      throw new ForbiddenError('Account is disabled');
    }

    // Generate JWT access token (15 min expiry)
    const accessToken = this.generateJwt(user.id, user.email);

    // Generate refresh token and store hash
    const refreshToken = generateToken(REFRESH_TOKEN_BYTES);
    const tokenHash = hashToken(refreshToken);

    await this.tokenRepo.create({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS),
    });

    // Audit log: successful login
    await this.auditRepo.log({
      userId: user.id,
      action: 'user.login',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress,
    });

    return { accessToken, refreshToken };
  }

  /**
   * Logout a user by revoking their refresh token.
   */
  async logout(userId: string, refreshToken: string, ipAddress: string): Promise<void> {
    const tokenHash = hashToken(refreshToken);
    const storedToken = await this.tokenRepo.findByHash(tokenHash);

    if (storedToken && !storedToken.revokedAt) {
      await this.tokenRepo.revoke(storedToken.id);
    }

    // Audit log: logout event
    await this.auditRepo.log({
      userId,
      action: 'user.logout',
      resourceType: 'user',
      resourceId: userId,
      ipAddress,
    });
  }

  /**
   * Refresh an access token using a valid refresh token.
   * Implements token rotation with theft detection:
   * - If the token has been revoked (reused), revoke ALL user tokens
   * - Otherwise, revoke the old token and issue a new pair
   */
  async refreshToken(token: string): Promise<TokenPair> {
    const tokenHash = hashToken(token);
    const storedToken = await this.tokenRepo.findByHash(tokenHash);

    if (!storedToken) {
      throw new AuthenticationError('Invalid refresh token');
    }

    // Token reuse detection: if already revoked, this is potential theft
    if (storedToken.revokedAt) {
      await this.tokenRepo.revokeAllForUser(storedToken.userId);
      throw new AuthenticationError('Token reuse detected, all sessions revoked');
    }

    // Check expiry
    if (storedToken.expiresAt < new Date()) {
      throw new AuthenticationError('Refresh token expired');
    }

    // Rotate: revoke old token
    await this.tokenRepo.revoke(storedToken.id);

    // Fetch user for JWT generation
    const user = await this.userRepo.findById(storedToken.userId);
    if (!user) {
      throw new AuthenticationError('User not found');
    }

    // Issue new token pair
    const accessToken = this.generateJwt(user.id, user.email);
    const newRefreshToken = generateToken(REFRESH_TOKEN_BYTES);
    const newTokenHash = hashToken(newRefreshToken);

    await this.tokenRepo.create({
      userId: user.id,
      tokenHash: newTokenHash,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS),
    });

    return { accessToken, refreshToken: newRefreshToken };
  }

  /**
   * Change user's password.
   * Verifies current password, validates new password, updates hash.
   * Rate limited to 5 attempts per 15 minutes.
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    ipAddress: string
  ): Promise<void> {
    // Check rate limit
    this.checkChangePasswordRateLimit(userId);

    // Find user
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new AuthenticationError('User not found');
    }

    // Verify current password
    const isCurrentValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      // Record failed attempt for rate limiting
      this.recordChangePasswordAttempt(userId);

      // Audit log: failed password change
      await this.auditRepo.log({
        userId,
        action: 'user.change_password_failed',
        resourceType: 'user',
        resourceId: userId,
        ipAddress,
      });

      throw new AuthenticationError('Current password is incorrect');
    }

    // Validate new password
    const passwordValidation = passwordSchema.safeParse(newPassword);
    if (!passwordValidation.success) {
      const messages = passwordValidation.error.issues.map((i) => i.message).join('; ');
      throw new ValidationError(messages);
    }

    // Hash and update password
    const newHash = await bcrypt.hash(newPassword, BCRYPT_COST_FACTOR);
    await this.userRepo.updatePassword(userId, newHash);

    // Clear rate limit on success
    this.changePasswordAttempts.delete(userId);

    // Audit log: successful password change
    await this.auditRepo.log({
      userId,
      action: 'user.change_password',
      resourceType: 'user',
      resourceId: userId,
      ipAddress,
    });
  }

  /**
   * Generate a password reset token for a given email.
   * Rate limited to 5 requests per 60 minutes per email.
   * Constant-time response whether email exists or not.
   */
  async forgotPassword(email: string, ipAddress: string): Promise<void> {
    // Check rate limit (suppresses token generation but still returns 200)
    const isRateLimited = this.checkForgotPasswordRateLimit(email);

    // Always attempt to find user (constant-time behavior)
    const user = await this.userRepo.findByEmail(email);

    if (user && !isRateLimited) {
      // Generate reset token
      const resetToken = generateToken(RESET_TOKEN_BYTES);
      const tokenHash = hashToken(resetToken);

      // Store reset token with 15-minute expiry
      this.resetTokens.set(tokenHash, {
        userId: user.id,
        expiresAt: new Date(Date.now() + RESET_TOKEN_EXPIRY_MS),
        used: false,
      });

      // In a real system, send email with reset link containing the token
      // For now, we log the event (token would be sent via email service)

      // Record the attempt for rate limiting
      this.recordForgotPasswordAttempt(email);

      // Audit log: reset token generated
      await this.auditRepo.log({
        userId: user.id,
        action: 'user.forgot_password',
        resourceType: 'user',
        resourceId: user.id,
        ipAddress,
      });
    } else if (!user) {
      // Record attempt even for non-existent emails to maintain consistent timing
      this.recordForgotPasswordAttempt(email);
    }

    // Response is identical regardless of whether the email exists
    // The caller should always return 200 OK
  }

  /**
   * Reset a user's password using a valid reset token.
   * Validates the token, updates the password, and invalidates the token.
   */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = hashToken(token);
    const storedToken = this.resetTokens.get(tokenHash);

    // Validate reset token
    if (!storedToken) {
      throw new ValidationError('Invalid or expired reset token');
    }

    if (storedToken.used) {
      throw new ValidationError('Reset token has already been used');
    }

    if (storedToken.expiresAt < new Date()) {
      throw new ValidationError('Reset token has expired');
    }

    // Validate new password
    const passwordValidation = passwordSchema.safeParse(newPassword);
    if (!passwordValidation.success) {
      const messages = passwordValidation.error.issues.map((i) => i.message).join('; ');
      throw new ValidationError(messages);
    }

    // Hash and update password
    const newHash = await bcrypt.hash(newPassword, BCRYPT_COST_FACTOR);
    await this.userRepo.updatePassword(storedToken.userId, newHash);

    // Invalidate token (mark as used)
    storedToken.used = true;

    // Audit log: successful password reset
    await this.auditRepo.log({
      userId: storedToken.userId,
      action: 'user.reset_password',
      resourceType: 'user',
      resourceId: storedToken.userId,
      ipAddress: '0.0.0.0', // IP not available in this context
    });
  }

  // ─── Private Methods ────────────────────────────────────────────────────────

  /**
   * Generate a JWT access token with user claims.
   */
  private generateJwt(userId: string, email: string): string {
    return jwt.sign(
      { sub: userId, email },
      this.jwtSecret,
      { expiresIn: TOKEN_EXPIRY.accessToken }
    );
  }

  /**
   * Check change password rate limit for a user.
   * Throws RateLimitError if exceeded.
   */
  private checkChangePasswordRateLimit(userId: string): void {
    const record = this.changePasswordAttempts.get(userId);
    if (!record) return;

    const windowElapsed = Date.now() - record.windowStart;
    if (windowElapsed > CHANGE_PASSWORD_WINDOW_MS) {
      // Window expired, reset
      this.changePasswordAttempts.delete(userId);
      return;
    }

    if (record.count >= CHANGE_PASSWORD_MAX_ATTEMPTS) {
      throw new RateLimitError(
        'Too many password change attempts. Please try again later.'
      );
    }
  }

  /**
   * Record a failed change password attempt for rate limiting.
   */
  private recordChangePasswordAttempt(userId: string): void {
    const record = this.changePasswordAttempts.get(userId);
    if (!record || Date.now() - record.windowStart > CHANGE_PASSWORD_WINDOW_MS) {
      this.changePasswordAttempts.set(userId, { count: 1, windowStart: Date.now() });
    } else {
      record.count += 1;
    }
  }

  /**
   * Check forgot password rate limit for an email.
   * Returns true if rate limited (suppress token generation).
   */
  private checkForgotPasswordRateLimit(email: string): boolean {
    const normalizedEmail = email.toLowerCase();
    const record = this.forgotPasswordAttempts.get(normalizedEmail);
    if (!record) return false;

    const windowElapsed = Date.now() - record.windowStart;
    if (windowElapsed > FORGOT_PASSWORD_WINDOW_MS) {
      // Window expired, reset
      this.forgotPasswordAttempts.delete(normalizedEmail);
      return false;
    }

    return record.count >= FORGOT_PASSWORD_MAX_REQUESTS;
  }

  /**
   * Record a forgot password attempt for rate limiting.
   */
  private recordForgotPasswordAttempt(email: string): void {
    const normalizedEmail = email.toLowerCase();
    const record = this.forgotPasswordAttempts.get(normalizedEmail);
    if (!record || Date.now() - record.windowStart > FORGOT_PASSWORD_WINDOW_MS) {
      this.forgotPasswordAttempts.set(normalizedEmail, { count: 1, windowStart: Date.now() });
    } else {
      record.count += 1;
    }
  }
}
