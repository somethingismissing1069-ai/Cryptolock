import { Request, Response, NextFunction } from 'express';
import * as jwt from 'jsonwebtoken';
import { AuthenticationError } from '../utils/errors';
import '../types';

/**
 * JWT payload structure expected after verification.
 * The 'sub' claim holds the user ID (standard JWT convention).
 */
interface JwtPayload {
  sub: string;
  email: string;
  iat?: number;
  exp?: number;
}

/**
 * Authentication middleware that verifies JWT tokens from the Authorization header.
 *
 * Extracts the Bearer token, verifies its signature and expiry using JWT_SECRET,
 * and attaches the decoded user ({ id, email }) to req.user.
 *
 * Returns 401 for:
 * - Missing Authorization header
 * - Malformed Authorization header (not "Bearer <token>")
 * - Invalid token signature
 * - Expired token
 * - Token missing required claims (id, email)
 *
 * Requirements: 3.4, 6.3
 */
export function authMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    throw new AuthenticationError('Missing authorization header');
  }

  const parts = authHeader.split(' ');

  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    throw new AuthenticationError('Invalid authorization header format');
  }

  const token = parts[1];

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AuthenticationError('Authentication service unavailable');
  }

  try {
    const decoded = jwt.verify(token, secret) as JwtPayload;

    if (!decoded.sub || !decoded.email) {
      throw new AuthenticationError('Invalid token payload');
    }

    req.user = {
      id: decoded.sub,
      email: decoded.email,
    };

    next();
  } catch (error) {
    if (error instanceof AuthenticationError) {
      throw error;
    }

    if (error instanceof jwt.TokenExpiredError) {
      throw new AuthenticationError('Token has expired');
    }

    if (error instanceof jwt.JsonWebTokenError) {
      throw new AuthenticationError('Invalid token');
    }

    throw new AuthenticationError('Authentication failed');
  }
}
