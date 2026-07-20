/**
 * File route definitions.
 * Maps HTTP endpoints to file controller handlers with appropriate middleware.
 *
 * Routes:
 * - POST /api/files/upload    - Upload files (auth, rate limited, multipart)
 * - GET /api/files            - List files (auth, query params)
 * - GET /api/files/:id        - Get file metadata (auth)
 * - GET /api/files/:id/download - Download file (auth)
 * - PUT /api/files/:id        - Rename file (auth, validated)
 * - DELETE /api/files/:id     - Delete file (auth)
 *
 * Requirements: 15.6, 15.7, 15.8, 15.9, 15.10, 15.11
 */
import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import { uploadRateLimiter } from '../middleware/rateLimiter.middleware';
import { validate } from '../middleware/validation.middleware';
import upload from '../middleware/upload.middleware';
import { fileRenameSchema } from '../validators/file.validator';
import {
  upload as uploadHandler,
  listFiles,
  getFile,
  downloadFile,
  renameFile,
  deleteFile,
} from '../controllers/file.controller';

const router = Router();

// POST /api/files/upload - Auth required, rate limited, multipart (max 20 files)
router.post(
  '/upload',
  authMiddleware,
  uploadRateLimiter,
  upload.array('files', 20),
  uploadHandler
);

// GET /api/files - Auth required, query params validated in controller
router.get(
  '/',
  authMiddleware,
  listFiles
);

// GET /api/files/:id - Auth required
router.get(
  '/:id',
  authMiddleware,
  getFile
);

// GET /api/files/:id/download - Auth required
router.get(
  '/:id/download',
  authMiddleware,
  downloadFile
);

// PUT /api/files/:id - Auth required, body validated
router.put(
  '/:id',
  authMiddleware,
  validate(fileRenameSchema, { contentType: 'application/json' }),
  renameFile
);

// DELETE /api/files/:id - Auth required
router.delete(
  '/:id',
  authMiddleware,
  deleteFile
);

export default router;
