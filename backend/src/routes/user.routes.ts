/**
 * User routes for CryptoLock.
 * Maps user profile endpoints to controller handlers.
 * All routes require authentication via authMiddleware.
 *
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 15.5
 */
import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validation.middleware';
import { updateProfileSchema } from '../validators/user.validator';
import { getProfile, updateProfile } from '../controllers/user.controller';

const router = Router();

// All user routes require authentication
router.use(authMiddleware);

/**
 * GET /api/user/profile
 * Returns the authenticated user's profile data including storage usage.
 * Excludes password_hash, encryption keys, token hashes, internal IDs.
 */
router.get('/profile', getProfile);

/**
 * PUT /api/user/profile
 * Updates the authenticated user's profile (name field).
 * Validates input against updateProfileSchema.
 */
router.put(
  '/profile',
  validate(updateProfileSchema, { contentType: 'application/json' }),
  updateProfile
);

export default router;
