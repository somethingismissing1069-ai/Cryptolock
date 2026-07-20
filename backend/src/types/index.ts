/**
 * Type definitions for CryptoLock backend.
 */

/**
 * Authenticated user payload attached to the request by auth middleware.
 */
export interface AuthUser {
  id: string;
  email: string;
  role?: string;
}

/**
 * Extend the Express Request interface to include the authenticated user.
 */
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
