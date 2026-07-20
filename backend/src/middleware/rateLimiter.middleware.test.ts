import { describe, it, expect, beforeEach } from 'vitest';
import express, { Request, Response } from 'express';
import request from 'supertest';
import { authRateLimiter, uploadRateLimiter } from './rateLimiter.middleware';

function createApp(limiter: any) {
  const app = express();
  app.use(limiter);
  app.get('/test', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });
  return app;
}

describe('rateLimiter.middleware', () => {
  describe('authRateLimiter', () => {
    let app: express.Application;

    beforeEach(() => {
      app = createApp(authRateLimiter);
    });

    it('should allow requests under the limit', async () => {
      const res = await request(app).get('/test');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    });

    it('should return 429 when rate limit is exceeded', async () => {
      // Send 10 requests to reach the limit
      for (let i = 0; i < 10; i++) {
        await request(app).get('/test');
      }

      // 11th request should be rate limited
      const res = await request(app).get('/test');
      expect(res.status).toBe(429);
      expect(res.body).toEqual({
        error: 'TooManyRequests',
        message: 'Rate limit exceeded. Try again later.',
        statusCode: 429,
      });
    });

    it('should include RateLimit standard headers', async () => {
      const res = await request(app).get('/test');
      expect(res.headers['ratelimit-limit']).toBeDefined();
      expect(res.headers['ratelimit-remaining']).toBeDefined();
    });

    it('should not include legacy X-RateLimit headers', async () => {
      const res = await request(app).get('/test');
      expect(res.headers['x-ratelimit-limit']).toBeUndefined();
      expect(res.headers['x-ratelimit-remaining']).toBeUndefined();
    });
  });

  describe('uploadRateLimiter', () => {
    let app: express.Application;

    beforeEach(() => {
      app = express();
      // Simulate authenticated user middleware
      app.use((req: any, _res, next) => {
        req.user = { id: 'user-123' };
        next();
      });
      app.use(uploadRateLimiter);
      app.get('/upload', (_req: Request, res: Response) => {
        res.status(200).json({ ok: true });
      });
    });

    it('should allow requests under the limit', async () => {
      const res = await request(app).get('/upload');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    });

    it('should return 429 when upload rate limit is exceeded', async () => {
      // Send 30 requests to reach the limit
      for (let i = 0; i < 30; i++) {
        await request(app).get('/upload');
      }

      // 31st request should be rate limited
      const res = await request(app).get('/upload');
      expect(res.status).toBe(429);
      expect(res.body).toEqual({
        error: 'TooManyRequests',
        message: 'Upload rate limit exceeded.',
        statusCode: 429,
      });
    });

    it('should use user ID as key when authenticated', async () => {
      // With user set, all requests from same user count together
      for (let i = 0; i < 30; i++) {
        await request(app).get('/upload');
      }
      const res = await request(app).get('/upload');
      expect(res.status).toBe(429);
    });
  });
});
