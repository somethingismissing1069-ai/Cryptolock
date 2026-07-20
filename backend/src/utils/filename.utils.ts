/**
 * Filename sanitization and validation utilities.
 * Provides security-focused filename handling to prevent path traversal,
 * injection attacks, and invalid filesystem operations.
 */

/**
 * Extract the file extension (including the leading dot) from a filename.
 * Returns empty string if no extension is found.
 */
function getExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.substring(lastDot) : '';
}

/**
 * Sanitize a filename by removing dangerous characters.
 * - Removes path separators (/ and \)
 * - Removes directory traversal sequences (..)
 * - Removes non-printable characters (ASCII 0-31, 127)
 * - Truncates to 255 characters (preserving extension)
 * - Returns 'unnamed_file' if sanitized result is empty
 */
export function sanitizeFilename(filename: string): string {
  let sanitized = filename
    .replace(/[\/\\]/g, '')           // Remove path separators
    .replace(/\.\./g, '')             // Remove traversal sequences
    .replace(/[\x00-\x1f\x7f]/g, '') // Remove non-printable chars
    .trim();

  if (sanitized.length > 255) {
    const ext = getExtension(sanitized);
    const nameMaxLen = 255 - ext.length;
    sanitized = sanitized.substring(0, nameMaxLen) + ext;
  }

  return sanitized || 'unnamed_file';
}

/**
 * Validate a filename for rename operations.
 * Allowed characters: alphanumeric, hyphens, underscores, dots, spaces.
 * Length: 1-255 characters.
 */
export function isValidFilename(filename: string): boolean {
  if (filename.length < 1 || filename.length > 255) return false;
  return /^[a-zA-Z0-9\-_. ]+$/.test(filename);
}
