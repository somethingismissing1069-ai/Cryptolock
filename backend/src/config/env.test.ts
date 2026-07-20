import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';

/**
 * We cannot directly import env.ts because it validates and exits on import.
 * Instead, we replicate the schema logic here and test the validation behavior.
 */

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL must not be empty'),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET must not be empty'),
  JWT_EXPIRY: z.string().min(1, 'JWT_EXPIRY must not be empty'),
  REFRESH_TOKEN_EXPIRY: z.string().min(1, 'REFRESH_TOKEN_EXPIRY must not be empty'),
  MASTER_ENCRYPTION_KEY: z.string().min(1, 'MASTER_ENCRYPTION_KEY must not be empty'),
  CORS_ORIGIN: z.string().min(1, 'CORS_ORIGIN must not be empty'),
  LOG_LEVEL: z.string().min(1, 'LOG_LEVEL must not be empty'),
  STORAGE_PATH: z.string().min(1, 'STORAGE_PATH must not be empty'),
  PORT: z.string().min(1, 'PORT must not be empty'),
});

const validEnv = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'test-secret-key-minimum-32-chars-long',
  JWT_EXPIRY: '15m',
  REFRESH_TOKEN_EXPIRY: '7d',
  MASTER_ENCRYPTION_KEY: 'a'.repeat(64),
  CORS_ORIGIN: 'http://localhost:3000',
  LOG_LEVEL: 'info',
  STORAGE_PATH: './uploads',
  PORT: '3000',
};

describe('Environment Configuration Validation', () => {
  describe('valid environment', () => {
    it('should pass validation when all required variables are present and non-empty', () => {
      const result = envSchema.safeParse(validEnv);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.DATABASE_URL).toBe(validEnv.DATABASE_URL);
        expect(result.data.JWT_SECRET).toBe(validEnv.JWT_SECRET);
        expect(result.data.JWT_EXPIRY).toBe(validEnv.JWT_EXPIRY);
        expect(result.data.REFRESH_TOKEN_EXPIRY).toBe(validEnv.REFRESH_TOKEN_EXPIRY);
        expect(result.data.MASTER_ENCRYPTION_KEY).toBe(validEnv.MASTER_ENCRYPTION_KEY);
        expect(result.data.CORS_ORIGIN).toBe(validEnv.CORS_ORIGIN);
        expect(result.data.LOG_LEVEL).toBe(validEnv.LOG_LEVEL);
        expect(result.data.STORAGE_PATH).toBe(validEnv.STORAGE_PATH);
        expect(result.data.PORT).toBe(validEnv.PORT);
      }
    });
  });

  describe('missing variables', () => {
    it('should fail when DATABASE_URL is missing', () => {
      const { DATABASE_URL, ...envWithout } = validEnv;
      const result = envSchema.safeParse(envWithout);
      expect(result.success).toBe(false);
    });

    it('should fail when JWT_SECRET is missing', () => {
      const { JWT_SECRET, ...envWithout } = validEnv;
      const result = envSchema.safeParse(envWithout);
      expect(result.success).toBe(false);
    });

    it('should fail when JWT_EXPIRY is missing', () => {
      const { JWT_EXPIRY, ...envWithout } = validEnv;
      const result = envSchema.safeParse(envWithout);
      expect(result.success).toBe(false);
    });

    it('should fail when REFRESH_TOKEN_EXPIRY is missing', () => {
      const { REFRESH_TOKEN_EXPIRY, ...envWithout } = validEnv;
      const result = envSchema.safeParse(envWithout);
      expect(result.success).toBe(false);
    });

    it('should fail when MASTER_ENCRYPTION_KEY is missing', () => {
      const { MASTER_ENCRYPTION_KEY, ...envWithout } = validEnv;
      const result = envSchema.safeParse(envWithout);
      expect(result.success).toBe(false);
    });

    it('should fail when CORS_ORIGIN is missing', () => {
      const { CORS_ORIGIN, ...envWithout } = validEnv;
      const result = envSchema.safeParse(envWithout);
      expect(result.success).toBe(false);
    });

    it('should fail when LOG_LEVEL is missing', () => {
      const { LOG_LEVEL, ...envWithout } = validEnv;
      const result = envSchema.safeParse(envWithout);
      expect(result.success).toBe(false);
    });

    it('should fail when STORAGE_PATH is missing', () => {
      const { STORAGE_PATH, ...envWithout } = validEnv;
      const result = envSchema.safeParse(envWithout);
      expect(result.success).toBe(false);
    });

    it('should fail when PORT is missing', () => {
      const { PORT, ...envWithout } = validEnv;
      const result = envSchema.safeParse(envWithout);
      expect(result.success).toBe(false);
    });

    it('should report all missing variables when multiple are absent', () => {
      const result = envSchema.safeParse({});
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.length).toBe(9);
      }
    });
  });

  describe('empty string variables', () => {
    it('should fail when DATABASE_URL is empty', () => {
      const result = envSchema.safeParse({ ...validEnv, DATABASE_URL: '' });
      expect(result.success).toBe(false);
    });

    it('should fail when JWT_SECRET is empty', () => {
      const result = envSchema.safeParse({ ...validEnv, JWT_SECRET: '' });
      expect(result.success).toBe(false);
    });

    it('should fail when MASTER_ENCRYPTION_KEY is empty', () => {
      const result = envSchema.safeParse({ ...validEnv, MASTER_ENCRYPTION_KEY: '' });
      expect(result.success).toBe(false);
    });

    it('should fail when PORT is empty', () => {
      const result = envSchema.safeParse({ ...validEnv, PORT: '' });
      expect(result.success).toBe(false);
    });
  });

  describe('process exit behavior', () => {
    it('should call process.exit(1) and write to stderr when validation fails', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {
        throw new Error('process.exit called');
      }) as any);
      const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

      // Clear module cache and set invalid env
      const originalEnv = { ...process.env };
      delete process.env.DATABASE_URL;
      delete process.env.JWT_SECRET;
      delete process.env.JWT_EXPIRY;
      delete process.env.REFRESH_TOKEN_EXPIRY;
      delete process.env.MASTER_ENCRYPTION_KEY;
      delete process.env.CORS_ORIGIN;
      delete process.env.LOG_LEVEL;
      delete process.env.STORAGE_PATH;
      delete process.env.PORT;

      try {
        // Dynamically import to trigger validation
        vi.resetModules();
        await import('./env').catch(() => {});
      } catch {
        // Expected
      }

      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(stderrSpy).toHaveBeenCalled();
      const stderrOutput = (stderrSpy.mock.calls[0]?.[0] as string) || '';
      expect(stderrOutput).toContain('Environment validation failed');

      // Restore
      Object.assign(process.env, originalEnv);
      exitSpy.mockRestore();
      stderrSpy.mockRestore();
    });

    it('should include variable names in the stderr error message', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {
        throw new Error('process.exit called');
      }) as any);
      const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

      const originalEnv = { ...process.env };
      // Remove just one variable to verify specific naming
      delete process.env.DATABASE_URL;
      // Set the rest to valid values
      process.env.JWT_SECRET = 'test-secret';
      process.env.JWT_EXPIRY = '15m';
      process.env.REFRESH_TOKEN_EXPIRY = '7d';
      process.env.MASTER_ENCRYPTION_KEY = 'a'.repeat(64);
      process.env.CORS_ORIGIN = 'http://localhost:3000';
      process.env.LOG_LEVEL = 'info';
      process.env.STORAGE_PATH = './uploads';
      process.env.PORT = '3000';

      try {
        vi.resetModules();
        await import('./env').catch(() => {});
      } catch {
        // Expected
      }

      expect(exitSpy).toHaveBeenCalledWith(1);
      const stderrOutput = (stderrSpy.mock.calls[0]?.[0] as string) || '';
      expect(stderrOutput).toContain('DATABASE_URL');

      // Restore
      Object.assign(process.env, originalEnv);
      exitSpy.mockRestore();
      stderrSpy.mockRestore();
    });
  });
});
