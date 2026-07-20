/**
 * Zod validation schemas for file-related endpoints.
 * Validates file rename requests and file list query parameters.
 * Exports helper functions for MIME type and file size validation
 * used by the file service and Multer configuration.
 *
 * Requirements: 7.5, 7.6, 7.7, 7.8, 10.1, 10.2
 */
import { z } from 'zod';
import {
  MAX_FILE_SIZE,
  MAX_FILES_PER_REQUEST,
  ALLOWED_MIME_TYPES,
  FILENAME_LIMITS,
  PAGINATION_DEFAULTS,
} from '../config/constants';

// ─── File Rename Schema ─────────────────────────────────────────────────────

/**
 * Schema for file rename requests.
 * Validates that the filename is between 1-255 characters and contains
 * only allowed characters: alphanumeric, hyphens, underscores, dots, spaces.
 */
export const fileRenameSchema = z.object({
  filename: z
    .string()
    .min(FILENAME_LIMITS.minLength, `Filename must be at least ${FILENAME_LIMITS.minLength} character`)
    .max(FILENAME_LIMITS.maxLength, `Filename must not exceed ${FILENAME_LIMITS.maxLength} characters`)
    .regex(
      /^[a-zA-Z0-9\-_. ]+$/,
      'Filename may only contain alphanumeric characters, hyphens, underscores, dots, and spaces'
    ),
});

export type FileRenameInput = z.infer<typeof fileRenameSchema>;

// ─── File List Query Schema ─────────────────────────────────────────────────

/**
 * Schema for file list query parameters.
 * Validates optional search, sort, and pagination parameters.
 */
export const fileListQuerySchema = z.object({
  search: z.string().min(1, 'Search query must be at least 1 character').optional(),
  sortBy: z.enum(['name', 'size', 'date']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  page: z.coerce
    .number()
    .int('Page must be an integer')
    .min(1, 'Page must be at least 1')
    .optional(),
  pageSize: z.coerce
    .number()
    .int('Page size must be an integer')
    .min(PAGINATION_DEFAULTS.minPageSize, `Page size must be at least ${PAGINATION_DEFAULTS.minPageSize}`)
    .max(PAGINATION_DEFAULTS.maxPageSize, `Page size must not exceed ${PAGINATION_DEFAULTS.maxPageSize}`)
    .optional(),
});

export type FileListQueryInput = z.infer<typeof fileListQuerySchema>;

// ─── Helper Functions ───────────────────────────────────────────────────────

/**
 * Check if a given MIME type is in the configured allowlist.
 * Used by Multer file filter and the file service for validation.
 */
export function isAllowedMimeType(mimeType: string): boolean {
  return ALLOWED_MIME_TYPES.includes(mimeType);
}

/**
 * Check if a file size is within the maximum allowed limit.
 * Used by Multer and the file service for validation.
 */
export function isWithinSizeLimit(sizeInBytes: number): boolean {
  return sizeInBytes >= 0 && sizeInBytes <= MAX_FILE_SIZE;
}

/**
 * Check if the number of files in a batch is within the allowed limit.
 * Used by the file service for batch upload validation.
 */
export function isWithinBatchLimit(fileCount: number): boolean {
  return fileCount >= 1 && fileCount <= MAX_FILES_PER_REQUEST;
}
