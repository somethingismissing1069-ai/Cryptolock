import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fc from 'fast-check';
import { Request, Response, NextFunction } from 'express';
import * as jwt from 'jsonwebtoken';
import { adminMiddleware } from './admin.middleware';

const TEST_SECRET = 'property-test-secret-key';

function createMockRequest(authHeader?: string): Partial<Request> {
  return {
    headers: authHeader !== undefined ? { authorization: authHeader } : {},
  };
}

function createMockResponse(): Partial<Response> & { statusCode?: number; body?: any } {
  const res: Partial<Response> & { statusCode?: number; body?: any } = {};
  res.status = vi.fn().mockImplementation((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = vi.fn().mockImplementation((data: any) => {
    res.body = data;
    return res;
  });
  return res;
}

describe('Feature: admin-panel, Property 7: Admin Middleware Authorization', () => {
  /**
   * **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
   *
   * For any request to a protected /api/admin/* endpoint, the admin middleware should:
   * pass the request if and only if it carries a valid, non-expired JWT with role = "super_admin";
   * return 401 for missing, invalid, or expired tokens; and return 403 for valid tokens without
   * the super_admin role.
   */

  let next: NextFunction;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    next = vi.fn();
  });

  afterEach(() => {
    delete process.env.JWT_SECRET;
    vi.restoreAllMocks();
  });

  it('should pass the request (call next) for any valid, non-expired JWT with role=super_admin', async () => {
    await fc.assert(
      fc.property(
        fc.uuid(),
        fc.emailAddress(),
        fc.integer({ min: 1, max: 60 }), // expiry in minutes (1-60)
        (userId, email, expiryMinutes) => {
          vi.clearAllMocks();
          next = vi.fn();

          const payload = { sub: userId, email, role: 'super_admin' };
          const token = jwt.sign(payload, TEST_SECRET, { expiresIn: `${expiryMinutes}m` });
          const req = createMockRequest(`Bearer ${token}`);
          const res = createMockResponse();

          adminMiddleware(req as Request, res as Response, next);

          // Property: next is called (request passes)
          expect(next).toHaveBeenCalledTimes(1);
          // Property: response status/json not called
          expect(res.status).not.toHaveBeenCalled();
          // Property: req.user is attached with correct data
          expect(req.user).toBeDefined();
          expect(req.user!.id).toBe(userId);
          expect(req.user!.email).toBe(email);
          expect(req.user!.role).toBe('super_admin');
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return 403 for any valid, non-expired JWT with role != super_admin', async () => {
    const nonAdminRoles = fc.oneof(
      fc.constant('user'),
      fc.constant('admin'),
      fc.constant('moderator'),
      fc.constant('editor'),
      fc.stringMatching(/^[a-z_]{1,20}$/).filter((s) => s !== 'super_admin')
    );

    await fc.assert(
      fc.property(
        fc.uuid(),
        fc.emailAddress(),
        nonAdminRoles,
        (userId, email, role) => {
          vi.clearAllMocks();
          next = vi.fn();

          const payload = { sub: userId, email, role };
          const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
          const req = createMockRequest(`Bearer ${token}`);
          const res = createMockResponse();

          adminMiddleware(req as Request, res as Response, next);

          // Property: next is NOT called
          expect(next).not.toHaveBeenCalled();
          // Property: returns 403 Forbidden
          expect(res.status).toHaveBeenCalledWith(403);
          expect(res.body).toEqual({
            error: 'Forbidden',
            message: 'Insufficient permissions',
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return 401 for expired JWTs regardless of role', async () => {
    await fc.assert(
      fc.property(
        fc.uuid(),
        fc.emailAddress(),
        fc.constantFrom('super_admin', 'user', 'admin'),
        (userId, email, role) => {
          vi.clearAllMocks();
          next = vi.fn();

          // Sign token that's already expired
          const payload = { sub: userId, email, role };
          const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '-1s' });
          const req = createMockRequest(`Bearer ${token}`);
          const res = createMockResponse();

          adminMiddleware(req as Request, res as Response, next);

          // Property: next is NOT called
          expect(next).not.toHaveBeenCalled();
          // Property: returns 401
          expect(res.status).toHaveBeenCalledWith(401);
          expect(res.body).toEqual({
            error: 'Unauthorized',
            message: 'Token has expired',
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should return 401 for invalid tokens (wrong secret, garbage, malformed)', async () => {
    const wrongSecretTokens = fc.tuple(fc.uuid(), fc.emailAddress()).map(([id, email]) => {
      const payload = { sub: id, email, role: 'super_admin' };
      return jwt.sign(payload, 'completely-wrong-secret-key', { expiresIn: '15m' });
    });

    const garbageTokens = fc.stringMatching(/^[A-Za-z0-9._-]{5,100}$/).filter((s) => {
      // Filter out anything that could accidentally be a valid JWT
      return s.split('.').length !== 3 || s.length < 20;
    });

    const invalidTokenArb = fc.oneof(wrongSecretTokens, garbageTokens);

    await fc.assert(
      fc.property(invalidTokenArb, (invalidToken) => {
        vi.clearAllMocks();
        next = vi.fn();

        const req = createMockRequest(`Bearer ${invalidToken}`);
        const res = createMockResponse();

        adminMiddleware(req as Request, res as Response, next);

        // Property: next is NOT called
        expect(next).not.toHaveBeenCalled();
        // Property: returns 401
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.body!.error).toBe('Unauthorized');
      }),
      { numRuns: 100 }
    );
  });

  it('should return 401 when authorization header is missing or has no Bearer prefix', async () => {
    const nonBearerPrefixes = fc.oneof(
      fc.constant(undefined), // no header at all
      fc.constant(''), // empty header
      fc.constant('Basic some-token'),
      fc.constant('Token some-token'),
      fc.tuple(
        fc.stringMatching(/^[A-Za-z]{1,10}$/).filter((s) => s !== 'Bearer'),
        fc.stringMatching(/^[A-Za-z0-9.]{1,30}$/)
      ).map(([prefix, token]) => `${prefix} ${token}`)
    );

    await fc.assert(
      fc.property(nonBearerPrefixes, (headerValue) => {
        vi.clearAllMocks();
        next = vi.fn();

        const req = createMockRequest(headerValue);
        const res = createMockResponse();

        adminMiddleware(req as Request, res as Response, next);

        // Property: next is NOT called
        expect(next).not.toHaveBeenCalled();
        // Property: returns 401
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.body!.error).toBe('Unauthorized');
      }),
      { numRuns: 100 }
    );
  });
});
