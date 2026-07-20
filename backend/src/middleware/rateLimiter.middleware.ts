import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';

/**
 * Rate limiter for authentication endpoints.
 * Limits to 10 requests per minute per IP address.
 *
 * Requirements: 11.3, 11.4
 */
export const authRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  standardHeaders: true, // Return rate limit info in RateLimit-* headers
  legacyHeaders: false, // Disable X-RateLimit-* headers
  keyGenerator: (req: Request): string => req.ip || '127.0.0.1',
  handler: (_req: Request, res: Response): void => {
    res.status(429).json({
      error: 'TooManyRequests',
      message: 'Rate limit exceeded. Try again later.',
      statusCode: 429,
    });
  },
});

/**
 * Rate limiter for file upload endpoints.
 * Limits to 30 requests per minute per authenticated user (falls back to IP).
 *
 * Requirements: 11.5, 11.6
 */
export const uploadRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request): string =>
    (req as any).user?.id || req.ip || '127.0.0.1',
  handler: (_req: Request, res: Response): void => {
    res.status(429).json({
      error: 'TooManyRequests',
      message: 'Upload rate limit exceeded.',
      statusCode: 429,
    });
  },
});
