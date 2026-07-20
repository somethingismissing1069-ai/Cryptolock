import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import * as jwt from 'jsonwebtoken';
import { adminMiddleware } from './admin.middleware';

const TEST_SECRET = 'test-secret-key-for-jwt-signing';

function createMockRequest(authHeader?: string): Partial<Request> {
  return {
    headers: authHeader !== undefined ? { authorization: authHeader } : {},
  };
}

function createMockResponse(): Partial<Response> {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe('adminMiddleware', () => {
  let next: NextFunction;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    next = vi.fn();
  });

  afterEach(() => {
    delete process.env.JWT_SECRET;
    vi.restoreAllMocks();
  });

  it('should call next and attach user for valid super_admin token', () => {
    const payload = { sub: 'admin-123', email: 'admin@example.com', role: 'super_admin' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toEqual({ id: 'admin-123', email: 'admin@example.com', role: 'super_admin' });
    expect(res.status).not.toHaveBeenCalled();
  });

  it('should return 401 when authorization header is missing', () => {
    const req = createMockRequest(undefined);
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Unauthorized',
      message: 'Missing authorization header',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 for malformed header (no Bearer prefix)', () => {
    const payload = { sub: 'admin-123', email: 'admin@example.com', role: 'super_admin' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Basic ${token}`);
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Unauthorized',
      message: 'Invalid authorization header format',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 for token signed with wrong secret', () => {
    const payload = { sub: 'admin-123', email: 'admin@example.com', role: 'super_admin' };
    const token = jwt.sign(payload, 'wrong-secret', { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Unauthorized',
      message: 'Invalid token',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 for expired token', () => {
    const payload = { sub: 'admin-123', email: 'admin@example.com', role: 'super_admin' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '-1s' });
    const req = createMockRequest(`Bearer ${token}`);
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Unauthorized',
      message: 'Token has expired',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 403 for valid token with role other than super_admin', () => {
    const payload = { sub: 'user-123', email: 'user@example.com', role: 'user' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Forbidden',
      message: 'Insufficient permissions',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 403 for valid token with no role claim', () => {
    const payload = { sub: 'user-123', email: 'user@example.com' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Forbidden',
      message: 'Insufficient permissions',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 when JWT_SECRET is not set', () => {
    delete process.env.JWT_SECRET;
    const req = createMockRequest('Bearer some-token');
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Unauthorized',
      message: 'Authentication service unavailable',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 for completely invalid token string', () => {
    const req = createMockRequest('Bearer not-a-valid-jwt');
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Unauthorized',
      message: 'Invalid token',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 for token missing sub claim', () => {
    const payload = { email: 'admin@example.com', role: 'super_admin' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Unauthorized',
      message: 'Invalid token payload',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 for token missing email claim', () => {
    const payload = { sub: 'admin-123', role: 'super_admin' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);
    const res = createMockResponse();

    adminMiddleware(req as Request, res as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Unauthorized',
      message: 'Invalid token payload',
    });
    expect(next).not.toHaveBeenCalled();
  });
});
