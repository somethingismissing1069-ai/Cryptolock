/**
 * Admin panel route definitions.
 * Maps HTTP endpoints to admin controller handlers with appropriate middleware.
 *
 * Routes:
 * - POST   /api/admin/login           — adminRateLimiter, validate(adminLoginSchema)
 * - POST   /api/admin/refresh         — validate(adminRefreshSchema)
 * - POST   /api/admin/logout          — adminMiddleware
 * - GET    /api/admin/statistics      — adminMiddleware
 * - GET    /api/admin/users           — adminMiddleware, validate(usersQuerySchema, { source: 'query' })
 * - GET    /api/admin/users/:id       — adminMiddleware
 * - PATCH  /api/admin/users/:id/status — adminMiddleware, validate(userStatusSchema)
 * - GET    /api/admin/files           — adminMiddleware, validate(filesQuerySchema, { source: 'query' })
 * - GET    /api/admin/audit-logs      — adminMiddleware, validate(auditLogsQuerySchema, { source: 'query' })
 *
 * Requirements: 2.1, 3.5, 4.1, 4.4, 4.6, 5.1, 6.1, 7.1
 */
import { Router } from 'express';
import { adminMiddleware } from '../middleware/admin.middleware';
import { adminRateLimiter } from '../middleware/adminRateLimiter.middleware';
import { validate } from '../middleware/validation.middleware';
import {
  adminLoginSchema,
  adminRefreshSchema,
  userStatusSchema,
  usersQuerySchema,
  filesQuerySchema,
  auditLogsQuerySchema,
} from '../validators/admin.validator';
import {
  adminLogin,
  adminRefresh,
  adminLogout,
  getStatistics,
  getUsers,
  getUserById,
  updateUserStatus,
  getFiles,
  getAuditLogs,
} from '../controllers/admin.controller';

const router = Router();

// POST /api/admin/login - Rate limited, validated
router.post(
  '/login',
  adminRateLimiter,
  validate(adminLoginSchema, { contentType: 'application/json' }),
  adminLogin
);

// POST /api/admin/refresh - Validated
router.post(
  '/refresh',
  validate(adminRefreshSchema, { contentType: 'application/json' }),
  adminRefresh
);

// POST /api/admin/logout - Admin auth required
router.post(
  '/logout',
  adminMiddleware,
  adminLogout
);

// GET /api/admin/statistics - Admin auth required
router.get(
  '/statistics',
  adminMiddleware,
  getStatistics
);

// GET /api/admin/users - Admin auth required, query validated
router.get(
  '/users',
  adminMiddleware,
  validate(usersQuerySchema, { source: 'query' }),
  getUsers
);

// GET /api/admin/users/:id - Admin auth required
router.get(
  '/users/:id',
  adminMiddleware,
  getUserById
);

// PATCH /api/admin/users/:id/status - Admin auth required, body validated
router.patch(
  '/users/:id/status',
  adminMiddleware,
  validate(userStatusSchema, { contentType: 'application/json' }),
  updateUserStatus
);

// GET /api/admin/files - Admin auth required, query validated
router.get(
  '/files',
  adminMiddleware,
  validate(filesQuerySchema, { source: 'query' }),
  getFiles
);

// GET /api/admin/audit-logs - Admin auth required, query validated
router.get(
  '/audit-logs',
  adminMiddleware,
  validate(auditLogsQuerySchema, { source: 'query' }),
  getAuditLogs
);

export default router;
