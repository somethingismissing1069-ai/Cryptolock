import { describe, it, expect, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { adminRateLimiter, adminLoginAttempts } from './adminRateLimiter.middleware';

function createMockReq(ip: string = '192.168.1.1'): Partial<Request> {
  return { ip };
}

function createMockRes(): Partial<Response> & { statusCode?: number; body?: any } {
  const res: any = {};
  res.statusCode = 200;
  res.body = null;
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data: any) => {
    res.body = data;
    return res;
  };
  return res;
}

describe('adminRateLimiter', () => {
  beforeEach(() => {
    adminLoginAttempts.clear();
  });

  it('should allow the first request from a new IP', () => {
    const req = createMockReq();
    const res = createMockRes();
    let nextCalled = false;
    const next: NextFunction = () => { nextCalled = true; };

    adminRateLimiter(req as Request, res as Response, next);

    expect(nextCalled).toBe(true);
    expect(res.statusCode).toBe(200);
  });

  it('should allow up to 5 requests from the same IP within the window', () => {
    const ip = '10.0.0.1';

    for (let i = 0; i < 5; i++) {
      const req = createMockReq(ip);
      const res = createMockRes();
      let nextCalled = false;
      const next: NextFunction = () => { nextCalled = true; };

      adminRateLimiter(req as Request, res as Response, next);

      expect(nextCalled).toBe(true);
      expect(res.statusCode).toBe(200);
    }
  });

  it('should return 429 on the 6th request from the same IP within the window', () => {
    const ip = '10.0.0.2';

    // Make 5 allowed requests
    for (let i = 0; i < 5; i++) {
      const req = createMockReq(ip);
      const res = createMockRes();
      const next: NextFunction = () => {};
      adminRateLimiter(req as Request, res as Response, next);
    }

    // 6th request should be rejected
    const req = createMockReq(ip);
    const res = createMockRes();
    let nextCalled = false;
    const next: NextFunction = () => { nextCalled = true; };

    adminRateLimiter(req as Request, res as Response, next);

    expect(nextCalled).toBe(false);
    expect(res.statusCode).toBe(429);
    expect(res.body).toEqual({
      error: 'TooManyRequests',
      message: 'Too many login attempts. Please try again later.',
    });
  });

  it('should reset the window after 15 minutes', () => {
    const ip = '10.0.0.3';

    // Simulate 5 attempts with an expired window
    adminLoginAttempts.set(ip, {
      count: 5,
      windowStart: Date.now() - 15 * 60 * 1000 - 1, // just past the 15-minute window
    });

    const req = createMockReq(ip);
    const res = createMockRes();
    let nextCalled = false;
    const next: NextFunction = () => { nextCalled = true; };

    adminRateLimiter(req as Request, res as Response, next);

    expect(nextCalled).toBe(true);
    expect(res.statusCode).toBe(200);
    // Window should be reset
    const attempt = adminLoginAttempts.get(ip);
    expect(attempt?.count).toBe(1);
  });

  it('should track different IPs independently', () => {
    const ip1 = '10.0.0.10';
    const ip2 = '10.0.0.20';

    // Exhaust ip1
    for (let i = 0; i < 5; i++) {
      const req = createMockReq(ip1);
      const res = createMockRes();
      const next: NextFunction = () => {};
      adminRateLimiter(req as Request, res as Response, next);
    }

    // ip2 should still be allowed
    const req = createMockReq(ip2);
    const res = createMockRes();
    let nextCalled = false;
    const next: NextFunction = () => { nextCalled = true; };

    adminRateLimiter(req as Request, res as Response, next);

    expect(nextCalled).toBe(true);
    expect(res.statusCode).toBe(200);
  });

  it('should use 127.0.0.1 as fallback when req.ip is undefined', () => {
    const req: Partial<Request> = { ip: undefined };
    const res = createMockRes();
    let nextCalled = false;
    const next: NextFunction = () => { nextCalled = true; };

    adminRateLimiter(req as Request, res as Response, next);

    expect(nextCalled).toBe(true);
    expect(adminLoginAttempts.has('127.0.0.1')).toBe(true);
  });
});
