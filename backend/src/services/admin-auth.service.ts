/**
 * Admin Authentication Service for CryptoLock.
 * Handles super_admin login, token refresh, and logout operations.
 *
 * Security considerations:
 * - Constant-time comparison for credential validation (dummy bcrypt on missing user)
 * - Uniform 401 "Invalid credentials" for any email/password mismatch
 * - JWT with role: "super_admin" and 15-minute expiry
 * - Refresh token rotation with 7-day expiry
 * - Audit logging for all auth events
 */
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { UserRepository } from '../repositories/user.repository';
import { TokenRepository } from '../repositories/token.repository';
import { AuditRepository } from '../repositories/audit.repository';
import { AuthenticationError } from '../utils/errors';
import { TOKEN_EXPIRY } from '../config/constants';

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface AdminTokenPair {
  accessToken: string;  // JWT with role: "super_admin", exp: 15m
  refreshToken: string; // opaque token, exp: 7d
}

export interface IAdminAuthService {
  login(email: string, password: string, ipAddress: string): Promise<AdminTokenPair>;
  refreshToken(token: string): Promise<AdminTokenPair>;
  logout(adminId: string, refreshToken: string, ipAddress: string): Promise<void>;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const REFRESH_TOKEN_BYTES = 48;
const REFRESH_TOKEN_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/** Dummy hash used for constant-time comparison when user doesn't exist */
const DUMMY_HASH = '$2b$12$LJ3m4sMKfRzb3Z1nG6H8/.qJVvzBFqZJhQ1G4L9mG5lA9BqK8OhVe';

// ─── Utility Functions ──────────────────────────────────────────────────────

/**
 * Hash a token using SHA-256 for secure storage.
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

// ─── Admin Auth Service Implementation ──────────────────────────────────────

export class AdminAuthService implements IAdminAuthService {
  private userRepo: UserRepository;
  private tokenRepo: TokenRepository;
  private auditRepo: AuditRepository;
  private jwtSecret: string;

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
   * Authenticate an admin user and issue JWT + refresh token pair.
   * Only users with role "super_admin" can authenticate through this endpoint.
   * Uses constant-time response for invalid credentials to prevent user enumeration.
   */
  async login(email: string, password: string, ipAddress: string): Promise<AdminTokenPair> {
    // Find user by email
    const user = await this.userRepo.findByEmail(email);

    // Determine if user exists and has super_admin role
    const isSuperAdmin = user?.role === 'super_admin';

    // Constant-time comparison: always run bcrypt.compare even if user doesn't exist
    // or doesn't have super_admin role. This prevents timing attacks.
    const passwordToCompare = isSuperAdmin ? user!.passwordHash : DUMMY_HASH;
    const isPasswordValid = await bcrypt.compare(password, passwordToCompare);

    if (!isSuperAdmin || !isPasswordValid) {
      // Audit log: failed admin login attempt
      await this.auditRepo.log({
        userId: null,
        action: 'admin.login_failed',
        resourceType: 'admin',
        resourceId: email,
        ipAddress,
      });
      throw new AuthenticationError('Invalid credentials');
    }

    // Generate JWT access token with super_admin role (15 min expiry)
    const accessToken = this.generateAdminJwt(user!.id, user!.email);

    // Generate refresh token and store hash
    const refreshToken = generateToken(REFRESH_TOKEN_BYTES);
    const tokenHash = hashToken(refreshToken);

    await this.tokenRepo.create({
      userId: user!.id,
      tokenHash,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS),
    });

    // Audit log: successful admin login
    await this.auditRepo.log({
      userId: user!.id,
      action: 'admin.login',
      resourceType: 'admin',
      resourceId: user!.id,
      ipAddress,
    });

    return { accessToken, refreshToken };
  }

  /**
   * Refresh an access token using a valid refresh token.
   * Implements token rotation with theft detection:
   * - If the token has been revoked (reused), revoke ALL user tokens
   * - Otherwise, revoke the old token and issue a new pair
   */
  async refreshToken(token: string): Promise<AdminTokenPair> {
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

    // Fetch user and verify they still have super_admin role
    const user = await this.userRepo.findById(storedToken.userId);
    if (!user || user.role !== 'super_admin') {
      throw new AuthenticationError('Invalid refresh token');
    }

    // Issue new token pair
    const accessToken = this.generateAdminJwt(user.id, user.email);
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
   * Logout an admin by revoking their refresh token.
   * Logs the audit event.
   */
  async logout(adminId: string, refreshToken: string, ipAddress: string): Promise<void> {
    const tokenHash = hashToken(refreshToken);
    const storedToken = await this.tokenRepo.findByHash(tokenHash);

    if (storedToken && !storedToken.revokedAt) {
      await this.tokenRepo.revoke(storedToken.id);
    }

    // Audit log: admin logout event
    await this.auditRepo.log({
      userId: adminId,
      action: 'admin.logout',
      resourceType: 'admin',
      resourceId: adminId,
      ipAddress,
    });
  }

  // ─── Private Methods ────────────────────────────────────────────────────────

  /**
   * Generate a JWT access token with admin claims.
   * Includes role: "super_admin" in the payload.
   */
  private generateAdminJwt(userId: string, email: string): string {
    return jwt.sign(
      {
        sub: userId,
        email,
        role: 'super_admin',
      },
      this.jwtSecret,
      { expiresIn: TOKEN_EXPIRY.accessToken }
    );
  }
}
