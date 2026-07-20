/**
 * Authentication controller handling HTTP request/response for auth operations.
 * Delegates business logic to AuthService and returns appropriate JSON responses.
 *
 * Requirements: 15.1, 15.2, 15.3, 15.4
 */
import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';
import { UserRepository } from '../repositories/user.repository';
import { TokenRepository } from '../repositories/token.repository';
import { AuditRepository } from '../repositories/audit.repository';

// ─── Service Initialization ─────────────────────────────────────────────────

const userRepository = new UserRepository();
const tokenRepository = new TokenRepository();
const auditRepository = new AuditRepository();

const authService = new AuthService(
  userRepository,
  tokenRepository,
  auditRepository,
  process.env.JWT_SECRET || ''
);

// ─── Controller Handlers ────────────────────────────────────────────────────

/**
 * POST /api/auth/register
 * Register a new user account.
 * Returns 201 with { userId } on success.
 */
export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password, name } = req.body;
    const ipAddress = req.ip || '0.0.0.0';

    const result = await authService.register({ email, password, name }, ipAddress);

    res.status(201).json({ userId: result.userId });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/login
 * Authenticate a user and return token pair.
 * Returns 200 with { accessToken, refreshToken } on success.
 */
export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password } = req.body;
    const ipAddress = req.ip || '0.0.0.0';

    const tokenPair = await authService.login({ email, password }, ipAddress);

    res.status(200).json({
      accessToken: tokenPair.accessToken,
      refreshToken: tokenPair.refreshToken,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/logout
 * Logout the authenticated user by revoking their refresh token.
 * Requires auth middleware. Returns 200 on success.
 */
export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const { refreshToken } = req.body;
    const ipAddress = req.ip || '0.0.0.0';

    await authService.logout(userId, refreshToken, ipAddress);

    res.status(200).json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/refresh
 * Refresh the access token using a valid refresh token.
 * Returns 200 with { accessToken, refreshToken } on success.
 */
export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { refreshToken } = req.body;

    const tokenPair = await authService.refreshToken(refreshToken);

    res.status(200).json({
      accessToken: tokenPair.accessToken,
      refreshToken: tokenPair.refreshToken,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/change-password
 * Change the authenticated user's password.
 * Requires auth middleware. Returns 200 on success.
 */
export async function changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const { currentPassword, newPassword } = req.body;
    const ipAddress = req.ip || '0.0.0.0';

    await authService.changePassword(userId, currentPassword, newPassword, ipAddress);

    res.status(200).json({ message: 'Password changed successfully' });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/forgot-password
 * Request a password reset token.
 * Always returns 200 regardless of whether email exists (security).
 */
export async function forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email } = req.body;
    const ipAddress = req.ip || '0.0.0.0';

    await authService.forgotPassword(email, ipAddress);

    res.status(200).json({ message: 'If an account exists with that email, a reset link has been sent' });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/reset-password
 * Reset password using a valid reset token.
 * Returns 200 on success.
 */
export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, newPassword } = req.body;

    await authService.resetPassword(token, newPassword);

    res.status(200).json({ message: 'Password reset successfully' });
  } catch (error) {
    next(error);
  }
}
