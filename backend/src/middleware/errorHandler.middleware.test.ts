import { describe, it, expect, vi } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { errorHandler } from './errorHandler.middleware';
import {
  AppError,
  ValidationError,
  AuthenticationError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  ServiceUnavailableError,
} from '../utils/errors';

function createMockReqRes(requestId?: string) {
  const req = {
    headers: requestId ? { 'x-request-id': requestId } : {},
  } as unknown as Request;

  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const res = { status, json } as unknown as Response;
  const next = vi.fn() as NextFunction;

  return { req, res, status, json, next };
}

describe('errorHandler middleware', () => {
  describe('Operational errors (AppError instances)', () => {
    it('should return correct status and structure for ValidationError', () => {
      const { req, res, status, json, next } = createMockReqRes('req-123');
      const error = new ValidationError('Email is invalid');

      errorHandler(error, req, res, next);

      expect(status).toHaveBeenCalledWith(400);
      expect(json).toHaveBeenCalledWith({
        error: 'ValidationError',
        message: 'Email is invalid',
        statusCode: 400,
        requestId: 'req-123',
      });
    });

    it('should return correct status for AuthenticationError', () => {
      const { req, res, status, json, next } = createMockReqRes('req-456');
      const error = new AuthenticationError('Token expired');

      errorHandler(error, req, res, next);

      expect(status).toHaveBeenCalledWith(401);
      expect(json).toHaveBeenCalledWith({
        error: 'AuthenticationError',
        message: 'Token expired',
        statusCode: 401,
        requestId: 'req-456',
      });
    });

    it('should return correct status for ForbiddenError', () => {
      const { req, res, status, json, next } = createMockReqRes();
      const error = new ForbiddenError();

      errorHandler(error, req, res, next);

      expect(status).toHaveBeenCalledWith(403);
      expect(json).toHaveBeenCalledWith({
        error: 'ForbiddenError',
        message: 'Access denied',
        statusCode: 403,
      });
    });

    it('should return correct status for NotFoundError', () => {
      const { req, res, status, json, next } = createMockReqRes('abc');
      const error = new NotFoundError('File not found');

      errorHandler(error, req, res, next);

      expect(status).toHaveBeenCalledWith(404);
      expect(json).toHaveBeenCalledWith({
        error: 'NotFoundError',
        message: 'File not found',
        statusCode: 404,
        requestId: 'abc',
      });
    });

    it('should return correct status for RateLimitError', () => {
      const { req, res, status, json, next } = createMockReqRes();
      const error = new RateLimitError();

      errorHandler(error, req, res, next);

      expect(status).toHaveBeenCalledWith(429);
      expect(json).toHaveBeenCalledWith({
        error: 'RateLimitError',
        message: 'Too many requests. Please try again later.',
        statusCode: 429,
      });
    });

    it('should return correct status for ServiceUnavailableError', () => {
      const { req, res, status, json, next } = createMockReqRes('svc-req');
      const error = new ServiceUnavailableError();

      errorHandler(error, req, res, next);

      expect(status).toHaveBeenCalledWith(503);
      expect(json).toHaveBeenCalledWith({
        error: 'ServiceUnavailableError',
        message: 'Service temporarily unavailable',
        statusCode: 503,
        requestId: 'svc-req',
      });
    });
  });

  describe('Unknown/unexpected errors', () => {
    it('should return 500 with generic message for unknown errors', () => {
      const { req, res, status, json, next } = createMockReqRes('req-789');
      const error = new Error('DB connection string leaked /var/db/secret');

      errorHandler(error, req, res, next);

      expect(status).toHaveBeenCalledWith(500);
      expect(json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'An unexpected error occurred',
        statusCode: 500,
        requestId: 'req-789',
      });
    });

    it('should NOT leak stack traces in the response', () => {
      const { req, res, status, json, next } = createMockReqRes();
      const error = new Error('Sensitive stack info');

      errorHandler(error, req, res, next);

      const responseBody = json.mock.calls[0][0];
      expect(responseBody).not.toHaveProperty('stack');
      expect(JSON.stringify(responseBody)).not.toContain('stack');
      expect(JSON.stringify(responseBody)).not.toContain('Sensitive stack info');
    });

    it('should NOT leak file paths in the response', () => {
      const { req, res, status, json, next } = createMockReqRes();
      const error = new Error('Error at /home/user/project/src/service.ts:42');

      errorHandler(error, req, res, next);

      const responseBody = json.mock.calls[0][0];
      expect(JSON.stringify(responseBody)).not.toContain('/home');
      expect(JSON.stringify(responseBody)).not.toContain('service.ts');
    });

    it('should NOT leak database queries in the response', () => {
      const { req, res, status, json, next } = createMockReqRes();
      const error = new Error('SELECT * FROM users WHERE password_hash = ...');

      errorHandler(error, req, res, next);

      const responseBody = json.mock.calls[0][0];
      expect(JSON.stringify(responseBody)).not.toContain('SELECT');
      expect(JSON.stringify(responseBody)).not.toContain('password_hash');
    });

    it('should NOT leak crypto params in the response', () => {
      const { req, res, status, json, next } = createMockReqRes();
      const error = new Error('AES key: abc123def456, IV: 0000ffff1111');

      errorHandler(error, req, res, next);

      const responseBody = json.mock.calls[0][0];
      expect(JSON.stringify(responseBody)).not.toContain('abc123def456');
      expect(JSON.stringify(responseBody)).not.toContain('0000ffff1111');
    });

    it('should treat non-operational AppError as unknown', () => {
      const { req, res, status, json, next } = createMockReqRes('x');
      const error = new AppError('Programming error', 500, 'FatalError', false);

      errorHandler(error, req, res, next);

      expect(status).toHaveBeenCalledWith(500);
      expect(json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'An unexpected error occurred',
        statusCode: 500,
        requestId: 'x',
      });
    });
  });

  describe('Request ID handling', () => {
    it('should include requestId when X-Request-Id header is present', () => {
      const { req, res, status, json, next } = createMockReqRes('correlation-123');
      const error = new ValidationError('bad input');

      errorHandler(error, req, res, next);

      const responseBody = json.mock.calls[0][0];
      expect(responseBody.requestId).toBe('correlation-123');
    });

    it('should omit requestId field when X-Request-Id header is absent', () => {
      const { req, res, status, json, next } = createMockReqRes();
      const error = new ValidationError('bad input');

      errorHandler(error, req, res, next);

      const responseBody = json.mock.calls[0][0];
      expect(responseBody).not.toHaveProperty('requestId');
    });
  });
});
