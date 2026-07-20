import { Request, Response, NextFunction } from 'express';
import * as jwt from 'jsonwebtoken';
import '../types';

/**
 * JWT payload structure for admin tokens.
 */
export interface AdminJwtPayload {
  sub: string;      // user ID
  email: string;
  role: "super_admin";
  iat?: number;
  exp?: number;
}

/**
 * Admin middleware that verifies JWT tokens and checks for super_admin role.
 *
 * Extracts the Bearer token, verifies its signature and expiry using JWT_SECRET,
 * checks the role claim equals "super_admin", and attaches the decoded admin user
 * ({ id, email, role }) to req.user.
 *
 * Returns:
 * - 401 for missing Authorization header
 * - 401 for malformed Authorization header (not "Bearer <token>")
 * - 401 for invalid token signature
 * - 401 for expired token (with message "Token has expired")
 * - 403 for valid token without super_admin role
 *
 * Requirements: 3.1, 3.2, 3.3, 3.4, 3.5
 */
export function adminMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing authorization header' });
    return;
  }

  const parts = authHeader.split(' ');

  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    res.status(401).json({ error: 'Unauthorized', message: 'Invalid authorization header format' });
    return;
  }

  const token = parts[1];

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(401).json({ error: 'Unauthorized', message: 'Authentication service unavailable' });
    return;
  }

  try {
    const decoded = jwt.verify(token, secret) as AdminJwtPayload;

    if (!decoded.sub || !decoded.email) {
      res.status(401).json({ error: 'Unauthorized', message: 'Invalid token payload' });
      return;
    }

    if (decoded.role !== 'super_admin') {
      res.status(403).json({ error: 'Forbidden', message: 'Insufficient permissions' });
      return;
    }

    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
    };

    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ error: 'Unauthorized', message: 'Token has expired' });
      return;
    }

    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: 'Unauthorized', message: 'Invalid token' });
      return;
    }

    res.status(401).json({ error: 'Unauthorized', message: 'Authentication failed' });
  }
}
