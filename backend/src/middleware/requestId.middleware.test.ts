import { describe, it, expect, vi } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { requestIdMiddleware } from './requestId.middleware';

function createMockReqRes(headers: Record<string, string> = {}) {
  const req = {
    headers: { ...headers },
  } as unknown as Request;

  const resHeaders: Record<string, string> = {};
  const res = {
    setHeader: vi.fn((name: string, value: string) => {
      resHeaders[name] = value;
    }),
    getHeader: (name: string) => resHeaders[name],
  } as unknown as Response;

  const next: NextFunction = vi.fn();

  return { req, res, next, resHeaders };
}

describe('requestIdMiddleware', () => {
  it('should generate a UUID v4 request ID when none is provided', () => {
    const { req, res, next } = createMockReqRes();

    requestIdMiddleware(req, res, next);

    const requestId = req.headers['x-request-id'] as string;
    expect(requestId).toBeDefined();
    expect(requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', requestId);
    expect(next).toHaveBeenCalled();
  });

  it('should preserve an existing X-Request-Id header from the request', () => {
    const existingId = 'my-custom-request-id-123';
    const { req, res, next } = createMockReqRes({ 'x-request-id': existingId });

    requestIdMiddleware(req, res, next);

    expect(req.headers['x-request-id']).toBe(existingId);
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', existingId);
    expect(next).toHaveBeenCalled();
  });

  it('should generate a new ID if the existing header is empty', () => {
    const { req, res, next } = createMockReqRes({ 'x-request-id': '' });

    requestIdMiddleware(req, res, next);

    const requestId = req.headers['x-request-id'] as string;
    expect(requestId).not.toBe('');
    expect(requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', requestId);
    expect(next).toHaveBeenCalled();
  });

  it('should generate a new ID if the existing header is only whitespace', () => {
    const { req, res, next } = createMockReqRes({ 'x-request-id': '   ' });

    requestIdMiddleware(req, res, next);

    const requestId = req.headers['x-request-id'] as string;
    expect(requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    expect(next).toHaveBeenCalled();
  });

  it('should always call next()', () => {
    const { req, res, next } = createMockReqRes();

    requestIdMiddleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
  });
});
