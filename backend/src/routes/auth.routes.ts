/**
 * Authentication route definitions.
 * Maps HTTP endpoints to auth controller handlers with appropriate middleware.
 *
 * Routes:
 * - POST /api/auth/register   - User registration (rate limited)
 * - POST /api/auth/login      - User login (rate limited)
 * - POST /api/auth/logout     - User logout (auth required)
 * - POST /api/auth/refresh    - Token refresh
 * - POST /api/auth/change-password - Change password (auth required)
 * - POST /api/auth/forgot-password - Request password reset
 * - POST /api/auth/reset-password  - Reset password with token
 *
 * Requirements: 15.1, 15.2, 15.3, 15.4
 */
import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import { authRateLimiter } from '../middleware/rateLimiter.middleware';
import { validate } from '../middleware/validation.middleware';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../validators/auth.validator';
import {
  register,
  login,
  logout,
  refresh,
  changePassword,
  forgotPassword,
  resetPassword,
} from '../controllers/auth.controller';

const router = Router();

// POST /api/auth/register - Rate limited, validated
router.post(
  '/register',
  authRateLimiter,
  validate(registerSchema, { contentType: 'application/json' }),
  register
);

// POST /api/auth/login - Rate limited, validated
router.post(
  '/login',
  authRateLimiter,
  validate(loginSchema, { contentType: 'application/json' }),
  login
);

// POST /api/auth/logout - Auth required
router.post(
  '/logout',
  authMiddleware,
  logout
);

// POST /api/auth/refresh - Validated
router.post(
  '/refresh',
  validate(refreshSchema, { contentType: 'application/json' }),
  refresh
);

// POST /api/auth/change-password - Auth required, validated
router.post(
  '/change-password',
  authMiddleware,
  validate(changePasswordSchema, { contentType: 'application/json' }),
  changePassword
);

// POST /api/auth/forgot-password - Validated
router.post(
  '/forgot-password',
  validate(forgotPasswordSchema, { contentType: 'application/json' }),
  forgotPassword
);

// POST /api/auth/reset-password - Validated
router.post(
  '/reset-password',
  validate(resetPasswordSchema, { contentType: 'application/json' }),
  resetPassword
);

export default router;
