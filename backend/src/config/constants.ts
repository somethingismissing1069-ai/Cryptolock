/**
 * App-wide constants and configuration values for CryptoLock.
 * Centralizes file size limits, MIME type allowlists, pagination defaults,
 * token expiry values, password rules, and filename limits.
 */

// ─── File Upload Limits ─────────────────────────────────────────────────────

/** Maximum file size in bytes (50 MB) */
export const MAX_FILE_SIZE = 50 * 1024 * 1024;

/** Maximum number of files allowed in a single upload request */
export const MAX_FILES_PER_REQUEST = 20;

// ─── Allowed MIME Types ─────────────────────────────────────────────────────

export const ALLOWED_MIME_TYPES: readonly string[] = [
  // Images
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',

  // Documents
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',

  // Text
  'text/plain',
  'text/csv',
  'application/json',
  'application/xml',
  'text/html',
  'text/css',
  'application/javascript',
  'application/typescript',
  'text/markdown',

  // Archives
  'application/zip',
  'application/x-tar',
  'application/gzip',

  // Audio
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',

  // Video
  'video/mp4',
  'video/webm',
] as const;

// ─── Pagination Defaults ────────────────────────────────────────────────────

export const PAGINATION_DEFAULTS = {
  /** Default number of items per page */
  pageSize: 20,
  /** Maximum allowed page size */
  maxPageSize: 100,
  /** Minimum allowed page size */
  minPageSize: 1,
} as const;

// ─── Password Rules ─────────────────────────────────────────────────────────

export const PASSWORD_RULES = {
  /** Minimum password length */
  minLength: 8,
  /** Maximum password length */
  maxLength: 128,
  /** Require at least one uppercase letter */
  requireUppercase: true,
  /** Require at least one lowercase letter */
  requireLowercase: true,
  /** Require at least one digit */
  requireDigit: true,
  /** Require at least one special character */
  requireSpecialChar: true,
} as const;

// ─── Filename Limits ────────────────────────────────────────────────────────

export const FILENAME_LIMITS = {
  /** Maximum filename length in characters */
  maxLength: 255,
  /** Minimum filename length in characters */
  minLength: 1,
} as const;

// ─── Token Expiry ───────────────────────────────────────────────────────────

export const TOKEN_EXPIRY = {
  /** JWT access token expiry duration */
  accessToken: '15m',
  /** Refresh token expiry duration */
  refreshToken: '7d',
  /** Password reset token expiry duration */
  resetToken: '15m',
} as const;
