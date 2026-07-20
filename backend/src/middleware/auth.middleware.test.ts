import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import * as jwt from 'jsonwebtoken';
import { authMiddleware } from './auth.middleware';
import { AuthenticationError } from '../utils/errors';

const TEST_SECRET = 'test-secret-key-for-jwt-signing';

function createMockRequest(authHeader?: string): Partial<Request> {
  return {
    headers: authHeader !== undefined ? { authorization: authHeader } : {},
  };
}

function createMockResponse(): Partial<Response> {
  return {};
}

describe('authMiddleware', () => {
  let next: NextFunction;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    next = vi.fn();
  });

  afterEach(() => {
    delete process.env.JWT_SECRET;
    vi.restoreAllMocks();
  });

  it('should attach user to request with valid token', () => {
    const payload = { sub: 'user-123', email: 'test@example.com' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);

    authMiddleware(req as Request, createMockResponse() as Response, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toEqual({ id: 'user-123', email: 'test@example.com' });
  });

  it('should throw AuthenticationError when authorization header is missing', () => {
    const req = createMockRequest(undefined);

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow(AuthenticationError);

    expect(next).not.toHaveBeenCalled();
  });

  it('should throw AuthenticationError for malformed header (no Bearer prefix)', () => {
    const payload = { sub: 'user-123', email: 'test@example.com' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Basic ${token}`);

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow(AuthenticationError);

    expect(next).not.toHaveBeenCalled();
  });

  it('should throw AuthenticationError for token signed with wrong secret', () => {
    const payload = { sub: 'user-123', email: 'test@example.com' };
    const token = jwt.sign(payload, 'wrong-secret', { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow(AuthenticationError);

    expect(next).not.toHaveBeenCalled();
  });

  it('should throw AuthenticationError for expired token', () => {
    const payload = { sub: 'user-123', email: 'test@example.com' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '-1s' });
    const req = createMockRequest(`Bearer ${token}`);

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow(AuthenticationError);

    expect(next).not.toHaveBeenCalled();
  });

  it('should throw AuthenticationError when token payload missing id', () => {
    const payload = { email: 'test@example.com' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow(AuthenticationError);

    expect(next).not.toHaveBeenCalled();
  });

  it('should throw AuthenticationError when token payload missing email', () => {
    const payload = { sub: 'user-123' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow(AuthenticationError);

    expect(next).not.toHaveBeenCalled();
  });

  it('should throw AuthenticationError when JWT_SECRET is not set', () => {
    delete process.env.JWT_SECRET;
    const req = createMockRequest('Bearer some-token');

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow(AuthenticationError);

    expect(next).not.toHaveBeenCalled();
  });

  it('should throw AuthenticationError for completely invalid token string', () => {
    const req = createMockRequest('Bearer not-a-valid-jwt');

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow(AuthenticationError);

    expect(next).not.toHaveBeenCalled();
  });

  it('should throw with "Token has expired" message for expired tokens', () => {
    const payload = { sub: 'user-123', email: 'test@example.com' };
    const token = jwt.sign(payload, TEST_SECRET, { expiresIn: '-1s' });
    const req = createMockRequest(`Bearer ${token}`);

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow('Token has expired');
  });

  it('should throw with "Invalid token" message for tampered tokens', () => {
    const payload = { sub: 'user-123', email: 'test@example.com' };
    const token = jwt.sign(payload, 'wrong-secret', { expiresIn: '15m' });
    const req = createMockRequest(`Bearer ${token}`);

    expect(() =>
      authMiddleware(req as Request, createMockResponse() as Response, next)
    ).toThrow('Invalid token');
  });
});
