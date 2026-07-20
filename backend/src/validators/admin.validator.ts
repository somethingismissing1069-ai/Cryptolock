/**
 * Zod validation schemas for admin panel endpoints.
 * Validates admin login, token refresh, user status updates,
 * and query parameters for users, files, and audit logs.
 *
 * Requirements: 2.1, 4.1, 5.1, 7.1
 */
import { z } from 'zod';

// ─── Admin Login Schema ─────────────────────────────────────────────────────

export const adminLoginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

// ─── Admin Refresh Schema ───────────────────────────────────────────────────

export const adminRefreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export type AdminRefreshInput = z.infer<typeof adminRefreshSchema>;

// ─── User Status Schema ─────────────────────────────────────────────────────

export const userStatusSchema = z.object({
  status: z.enum(['active', 'disabled'], {
    errorMap: () => ({ message: 'Status must be "active" or "disabled"' }),
  }),
});

export type UserStatusInput = z.infer<typeof userStatusSchema>;

// ─── Users Query Schema ─────────────────────────────────────────────────────

export const usersQuerySchema = z.object({
  search: z.string().optional(),
  sortBy: z.enum(['name', 'email', 'createdAt']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export type UsersQueryInput = z.infer<typeof usersQuerySchema>;

// ─── Files Query Schema ─────────────────────────────────────────────────────

export const filesQuerySchema = z.object({
  search: z.string().optional(),
  userId: z.string().uuid('Invalid user ID format').optional(),
  sortBy: z.enum(['name', 'size', 'date', 'owner']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export type FilesQueryInput = z.infer<typeof filesQuerySchema>;

// ─── Audit Logs Query Schema ────────────────────────────────────────────────

export const auditLogsQuerySchema = z.object({
  userId: z.string().uuid('Invalid user ID format').optional(),
  action: z.string().optional(),
  startDate: z.string().datetime({ message: 'Invalid ISO 8601 date format' }).optional(),
  endDate: z.string().datetime({ message: 'Invalid ISO 8601 date format' }).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional().default(50),
});

export type AuditLogsQueryInput = z.infer<typeof auditLogsQuerySchema>;
