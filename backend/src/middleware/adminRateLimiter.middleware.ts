import { Request, Response, NextFunction } from 'express';

/**
 * Tracks login attempts per IP address for rate limiting.
 */
interface AdminLoginAttempt {
  count: number;
  windowStart: number;
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;

/**
 * In-memory store for admin login rate limiting, keyed by IP address.
 */
export const adminLoginAttempts: Map<string, AdminLoginAttempt> = new Map();

/**
 * Rate limiter middleware for the admin login endpoint.
 *
 * Limits each IP address to 5 login attempts per 15-minute window.
 * Returns 429 Too Many Requests when the limit is exceeded.
 * Resets the window after 15 minutes expire.
 *
 * Requirements: 2.7
 */
export function adminRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || '127.0.0.1';
  const now = Date.now();

  const attempt = adminLoginAttempts.get(ip);

  if (attempt) {
    const elapsed = now - attempt.windowStart;

    if (elapsed >= WINDOW_MS) {
      // Window expired — reset
      adminLoginAttempts.set(ip, { count: 1, windowStart: now });
      next();
      return;
    }

    if (attempt.count >= MAX_ATTEMPTS) {
      // Limit exceeded within the window
      res.status(429).json({
        error: 'TooManyRequests',
        message: 'Too many login attempts. Please try again later.',
      });
      return;
    }

    // Increment attempt count
    attempt.count += 1;
    next();
    return;
  }

  // First attempt from this IP
  adminLoginAttempts.set(ip, { count: 1, windowStart: now });
  next();
}
