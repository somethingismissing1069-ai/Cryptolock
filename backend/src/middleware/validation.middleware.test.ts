import { describe, it, expect } from 'vitest';
import { Request, Response } from 'express';
import { z } from 'zod';
import { validate } from './validation.middleware';

/**
 * Helper to create a mock Express request.
 */
function mockRequest(overrides: Partial<Request> = {}): Request {
  return {
    body: {},
    headers: { 'content-type': 'application/json' },
    ...overrides,
  } as unknown as Request;
}

/**
 * Helper to create a mock Express response with captured output.
 */
function mockResponse() {
  const res: Partial<Response> & { _status?: number; _json?: unknown } = {};
  res.status = (code: number) => {
    res._status = code;
    return res as Response;
  };
  res.json = (data: unknown) => {
    res._json = data;
    return res as Response;
  };
  return res as Response & { _status?: number; _json?: unknown };
}

describe('validation.middleware', () => {
  const testSchema = z.object({
    email: z.string().email('Invalid email format'),
    name: z.string().min(1, 'Name is required').max(100),
  });

  describe('validate()', () => {
    it('should call next() with valid body and set parsed data on req.body', () => {
      const req = mockRequest({ body: { email: 'test@example.com', name: 'John' } });
      const res = mockResponse();
      let nextCalled = false;
      const next = () => { nextCalled = true; };

      validate(testSchema)(req, res, next);

      expect(nextCalled).toBe(true);
      expect(req.body).toEqual({ email: 'test@example.com', name: 'John' });
    });

    it('should strip unknown fields from the validated body when schema uses strict/strip', () => {
      const strictSchema = z.object({
        email: z.string().email(),
      });

      const req = mockRequest({ body: { email: 'test@example.com', extra: 'field' } });
      const res = mockResponse();
      let nextCalled = false;
      const next = () => { nextCalled = true; };

      validate(strictSchema)(req, res, next);

      expect(nextCalled).toBe(true);
      // Zod strips unknown fields by default in .object()
      expect(req.body).toEqual({ email: 'test@example.com' });
    });

    it('should return 400 with field-level error details on validation failure', () => {
      const req = mockRequest({ body: { email: 'not-an-email', name: '' } });
      const res = mockResponse();
      let nextCalled = false;
      const next = () => { nextCalled = true; };

      validate(testSchema)(req, res, next);

      expect(nextCalled).toBe(false);
      expect(res._status).toBe(400);
      expect(res._json).toMatchObject({
        error: 'ValidationError',
        message: 'Validation failed',
        statusCode: 400,
      });
      // Should have details array with field-level errors
      const json = res._json as { details: Array<{ field: string; message: string; code: string }> };
      expect(json.details).toBeInstanceOf(Array);
      expect(json.details.length).toBeGreaterThan(0);
      expect(json.details[0]).toHaveProperty('field');
      expect(json.details[0]).toHaveProperty('message');
      expect(json.details[0]).toHaveProperty('code');
    });

    it('should include all field errors in details', () => {
      const req = mockRequest({ body: {} }); // missing both email and name
      const res = mockResponse();
      const next = () => {};

      validate(testSchema)(req, res, next);

      const json = res._json as { details: Array<{ field: string; message: string; code: string }> };
      const fields = json.details.map((d) => d.field);
      expect(fields).toContain('email');
      expect(fields).toContain('name');
    });

    it('should reject request with wrong Content-Type when contentType option is set', () => {
      const req = mockRequest({
        body: { email: 'test@example.com', name: 'John' },
        headers: { 'content-type': 'text/plain' },
      });
      const res = mockResponse();
      let nextCalled = false;
      const next = () => { nextCalled = true; };

      validate(testSchema, { contentType: 'application/json' })(req, res, next);

      expect(nextCalled).toBe(false);
      expect(res._status).toBe(400);
      expect(res._json).toMatchObject({
        error: 'ValidationError',
        message: 'Expected Content-Type: application/json',
        statusCode: 400,
      });
    });

    it('should accept request with matching Content-Type', () => {
      const req = mockRequest({
        body: { email: 'test@example.com', name: 'John' },
        headers: { 'content-type': 'application/json; charset=utf-8' },
      });
      const res = mockResponse();
      let nextCalled = false;
      const next = () => { nextCalled = true; };

      validate(testSchema, { contentType: 'application/json' })(req, res, next);

      expect(nextCalled).toBe(true);
    });

    it('should accept multipart/form-data Content-Type with boundary', () => {
      const req = mockRequest({
        body: { email: 'test@example.com', name: 'John' },
        headers: { 'content-type': 'multipart/form-data; boundary=----WebKitFormBoundary' },
      });
      const res = mockResponse();
      let nextCalled = false;
      const next = () => { nextCalled = true; };

      validate(testSchema, { contentType: 'multipart/form-data' })(req, res, next);

      expect(nextCalled).toBe(true);
    });

    it('should reject request with missing Content-Type header when contentType option is set', () => {
      const req = mockRequest({
        body: { email: 'test@example.com', name: 'John' },
        headers: {},
      });
      const res = mockResponse();
      let nextCalled = false;
      const next = () => { nextCalled = true; };

      validate(testSchema, { contentType: 'application/json' })(req, res, next);

      expect(nextCalled).toBe(false);
      expect(res._status).toBe(400);
    });

    it('should not check Content-Type when no contentType option is provided', () => {
      const req = mockRequest({
        body: { email: 'test@example.com', name: 'John' },
        headers: { 'content-type': 'text/plain' },
      });
      const res = mockResponse();
      let nextCalled = false;
      const next = () => { nextCalled = true; };

      validate(testSchema)(req, res, next);

      expect(nextCalled).toBe(true);
    });

    it('should handle nested field paths in error details', () => {
      const nestedSchema = z.object({
        user: z.object({
          email: z.string().email('Invalid email'),
        }),
      });

      const req = mockRequest({ body: { user: { email: 'bad' } } });
      const res = mockResponse();
      const next = () => {};

      validate(nestedSchema)(req, res, next);

      const json = res._json as { details: Array<{ field: string; message: string; code: string }> };
      expect(json.details[0].field).toBe('user.email');
    });
  });
});
