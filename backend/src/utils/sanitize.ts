/**
 * XSS sanitization utility.
 * Encodes HTML entities in user-supplied strings to prevent XSS injection.
 */

/**
 * Sanitize a string by encoding HTML entities that could be used for XSS attacks.
 * Encodes: & < > " ' /
 *
 * @param input - The user-supplied string to sanitize
 * @returns The sanitized string with HTML entities encoded
 */
export function sanitizeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}
