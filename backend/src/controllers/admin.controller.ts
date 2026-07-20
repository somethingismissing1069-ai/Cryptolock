/**
 * Admin controller for CryptoLock.
 * Handles HTTP request/response for all admin panel operations.
 * Delegates business logic to dedicated admin services and returns appropriate JSON responses.
 *
 * Requirements: 2.1, 4.1, 4.4, 4.6, 5.1, 6.1, 7.1
 */
import { Request, Response, NextFunction } from 'express';
import { AdminAuthService } from '../services/admin-auth.service';
import { AdminStatsService } from '../services/admin-stats.service';
import { AdminUserService } from '../services/admin-user.service';
import { AdminFileService } from '../services/admin-file.service';
import { AdminAuditService } from '../services/admin-audit.service';
import { UserRepository } from '../repositories/user.repository';
import { TokenRepository } from '../repositories/token.repository';
import { AuditRepository } from '../repositories/audit.repository';

// ─── Service Initialization ─────────────────────────────────────────────────

const userRepository = new UserRepository();
const tokenRepository = new TokenRepository();
const auditRepository = new AuditRepository();

const adminAuthService = new AdminAuthService(
  userRepository,
  tokenRepository,
  auditRepository,
  process.env.JWT_SECRET || ''
);

const adminStatsService = new AdminStatsService();
const adminUserService = new AdminUserService(tokenRepository, auditRepository);
const adminFileService = new AdminFileService();
const adminAuditService = new AdminAuditService();

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Recursively converts bigint values to strings for JSON serialization.
 * JSON.stringify does not support BigInt natively.
 */
function serializeBigInts<T>(obj: T): T {
  if (obj === null || obj === undefined) {
    return obj;
  }
  if (typeof obj === 'bigint') {
    return Number(obj) as unknown as T;
  }
  if (Array.isArray(obj)) {
    return obj.map(serializeBigInts) as unknown as T;
  }
  if (typeof obj === 'object' && !(obj instanceof Date)) {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      result[key] = serializeBigInts(value);
    }
    return result as T;
  }
  return obj;
}

// ─── Auth Handlers ──────────────────────────────────────────────────────────

/**
 * POST /api/admin/login
 * Authenticate the Super Admin and return a JWT + refresh token pair.
 * Returns 200 with { accessToken, refreshToken } on success.
 */
export async function adminLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password } = req.body;
    const ipAddress = req.ip || '0.0.0.0';

    const tokenPair = await adminAuthService.login(email, password, ipAddress);

    res.status(200).json({
      accessToken: tokenPair.accessToken,
      refreshToken: tokenPair.refreshToken,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/admin/refresh
 * Refresh the admin access token using a valid refresh token.
 * Returns 200 with { accessToken, refreshToken } on success.
 */
export async function adminRefresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { refreshToken } = req.body;

    const tokenPair = await adminAuthService.refreshToken(refreshToken);

    res.status(200).json({
      accessToken: tokenPair.accessToken,
      refreshToken: tokenPair.refreshToken,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/admin/logout
 * Logout the Super Admin by revoking the refresh token.
 * Returns 200 on success.
 */
export async function adminLogout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const adminId = req.user!.id;
    const { refreshToken } = req.body;
    const ipAddress = req.ip || '0.0.0.0';

    await adminAuthService.logout(adminId, refreshToken, ipAddress);

    res.status(200).json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
}

// ─── Statistics Handler ─────────────────────────────────────────────────────

/**
 * GET /api/admin/statistics
 * Return aggregated system metrics for the admin dashboard.
 * Returns 200 with statistics object.
 */
export async function getStatistics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const stats = await adminStatsService.getStatistics();

    res.status(200).json(serializeBigInts(stats));
  } catch (error) {
    next(error);
  }
}

// ─── User Management Handlers ───────────────────────────────────────────────

/**
 * GET /api/admin/users
 * Return a paginated list of all users with file count and storage.
 * Returns 200 with { data, total, page, pageSize, totalPages }.
 */
export async function getUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { search, sortBy, sortOrder, page, pageSize } = req.query;

    const result = await adminUserService.getUsers({
      search: search as string | undefined,
      sortBy: sortBy as 'name' | 'email' | 'createdAt' | undefined,
      sortOrder: sortOrder as 'asc' | 'desc' | undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });

    res.status(200).json(serializeBigInts(result));
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/admin/users/:id
 * Return detailed information for a specific user.
 * Returns 200 with user detail object.
 */
export async function getUserById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;

    const user = await adminUserService.getUserById(id);

    res.status(200).json(serializeBigInts(user));
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/admin/users/:id/status
 * Update a user's status (active or disabled).
 * Returns 200 with success message.
 */
export async function updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const adminId = req.user!.id;
    const ipAddress = req.ip || '0.0.0.0';

    await adminUserService.updateUserStatus(id, status, adminId, ipAddress);

    res.status(200).json({ message: 'User status updated successfully' });
  } catch (error) {
    next(error);
  }
}

// ─── File Overview Handler ──────────────────────────────────────────────────

/**
 * GET /api/admin/files
 * Return a paginated list of all files with metadata.
 * Returns 200 with { data, total, page, pageSize, totalPages }.
 */
export async function getFiles(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { search, userId, sortBy, sortOrder, page, pageSize } = req.query;

    const result = await adminFileService.getFiles({
      search: search as string | undefined,
      userId: userId as string | undefined,
      sortBy: sortBy as 'name' | 'size' | 'date' | 'owner' | undefined,
      sortOrder: sortOrder as 'asc' | 'desc' | undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });

    res.status(200).json(serializeBigInts(result));
  } catch (error) {
    next(error);
  }
}

// ─── Audit Logs Handler ─────────────────────────────────────────────────────

/**
 * GET /api/admin/audit-logs
 * Return a paginated list of audit log entries with optional filtering.
 * Returns 200 with { data, total, page, pageSize, totalPages }.
 */
export async function getAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { userId, action, startDate, endDate, page, pageSize } = req.query;

    const result = await adminAuditService.getAuditLogs({
      userId: userId as string | undefined,
      action: action as string | undefined,
      startDate: startDate as string | undefined,
      endDate: endDate as string | undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });

    res.status(200).json(serializeBigInts(result));
  } catch (error) {
    next(error);
  }
}
