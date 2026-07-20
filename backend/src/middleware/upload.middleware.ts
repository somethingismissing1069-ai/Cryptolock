/**
 * Multer configuration for multipart file upload handling.
 * Uses memory storage so files are processed in-memory before encryption.
 * Enforces file size limits, batch limits, and MIME type allowlist.
 *
 * Requirements: 7.2, 7.5, 7.6
 */

import multer from 'multer';
import { Request } from 'express';
import {
  MAX_FILE_SIZE,
  MAX_FILES_PER_REQUEST,
  ALLOWED_MIME_TYPES,
} from '../config/constants';

/**
 * File filter that rejects files with MIME types not in the allowlist.
 */
const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
): void => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type '${file.mimetype}' is not permitted`));
  }
};

/**
 * Configured Multer instance with:
 * - Memory storage (files held in Buffer before encryption)
 * - 50MB max file size
 * - 20 files max per request
 * - MIME type allowlist filter
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES_PER_REQUEST,
  },
  fileFilter,
});

export default upload;
