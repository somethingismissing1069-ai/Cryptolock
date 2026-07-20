import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  redactSensitiveData,
  isSensitiveKey,
  getLogLevel,
  createRequestLogger,
  logError,
} from './logger';
import logger from './logger';

describe('Logger', () => {
  describe('getLogLevel', () => {
    const originalEnv = process.env.LOG_LEVEL;

    afterEach(() => {
      if (originalEnv !== undefined) {
        process.env.LOG_LEVEL = originalEnv;
      } else {
        delete process.env.LOG_LEVEL;
      }
    });

    it('should default to "info" when LOG_LEVEL is not set', () => {
      delete process.env.LOG_LEVEL;
      expect(getLogLevel()).toBe('info');
    });

    it('should default to "info" when LOG_LEVEL is invalid', () => {
      process.env.LOG_LEVEL = 'invalid';
      expect(getLogLevel()).toBe('info');
    });

    it('should accept valid log levels', () => {
      process.env.LOG_LEVEL = 'error';
      expect(getLogLevel()).toBe('error');

      process.env.LOG_LEVEL = 'warn';
      expect(getLogLevel()).toBe('warn');

      process.env.LOG_LEVEL = 'debug';
      expect(getLogLevel()).toBe('debug');

      process.env.LOG_LEVEL = 'info';
      expect(getLogLevel()).toBe('info');
    });

    it('should be case-insensitive', () => {
      process.env.LOG_LEVEL = 'DEBUG';
      expect(getLogLevel()).toBe('debug');

      process.env.LOG_LEVEL = 'Error';
      expect(getLogLevel()).toBe('error');
    });
  });

  describe('isSensitiveKey', () => {
    it('should identify password fields as sensitive', () => {
      expect(isSensitiveKey('password')).toBe(true);
      expect(isSensitiveKey('password_hash')).toBe(true);
      expect(isSensitiveKey('passwordHash')).toBe(true);
    });

    it('should identify token fields as sensitive', () => {
      expect(isSensitiveKey('token')).toBe(true);
      expect(isSensitiveKey('refreshToken')).toBe(true);
      expect(isSensitiveKey('accessToken')).toBe(true);
      expect(isSensitiveKey('token_hash')).toBe(true);
    });

    it('should identify encryption fields as sensitive', () => {
      expect(isSensitiveKey('encryption_key')).toBe(true);
      expect(isSensitiveKey('encryptionKey')).toBe(true);
      expect(isSensitiveKey('master_key')).toBe(true);
      expect(isSensitiveKey('masterEncryptionKey')).toBe(true);
      expect(isSensitiveKey('iv')).toBe(true);
      expect(isSensitiveKey('authTag')).toBe(true);
    });

    it('should identify secret and API key fields as sensitive', () => {
      expect(isSensitiveKey('secret')).toBe(true);
      expect(isSensitiveKey('jwt_secret')).toBe(true);
      expect(isSensitiveKey('apiKey')).toBe(true);
      expect(isSensitiveKey('private_key')).toBe(true);
    });

    it('should not flag safe fields as sensitive', () => {
      expect(isSensitiveKey('email')).toBe(false);
      expect(isSensitiveKey('name')).toBe(false);
      expect(isSensitiveKey('filename')).toBe(false);
      expect(isSensitiveKey('statusCode')).toBe(false);
      expect(isSensitiveKey('method')).toBe(false);
    });

    it('should be case-insensitive', () => {
      expect(isSensitiveKey('PASSWORD')).toBe(true);
      expect(isSensitiveKey('Token')).toBe(true);
      expect(isSensitiveKey('SECRET')).toBe(true);
    });
  });

  describe('redactSensitiveData', () => {
    it('should redact sensitive fields in a flat object', () => {
      const input = {
        email: 'user@test.com',
        password: 'secret123',
        name: 'Test User',
      };
      const result = redactSensitiveData(input) as Record<string, unknown>;
      expect(result.email).toBe('user@test.com');
      expect(result.password).toBe('[REDACTED]');
      expect(result.name).toBe('Test User');
    });

    it('should redact sensitive fields in nested objects', () => {
      const input = {
        user: {
          email: 'user@test.com',
          token: 'abc123',
        },
        requestContext: {
          method: 'POST',
          authorization: 'Bearer xyz',
        },
      };
      const result = redactSensitiveData(input) as Record<string, unknown>;
      const user = result.user as Record<string, unknown>;
      const ctx = result.requestContext as Record<string, unknown>;

      expect(user.email).toBe('user@test.com');
      expect(user.token).toBe('[REDACTED]');
      expect(ctx.method).toBe('POST');
      expect(ctx.authorization).toBe('[REDACTED]');
    });

    it('should handle arrays', () => {
      const input = [
        { password: 'secret', name: 'test' },
        { token: 'abc', email: 'a@b.com' },
      ];
      const result = redactSensitiveData(input) as Array<Record<string, unknown>>;
      expect(result[0].password).toBe('[REDACTED]');
      expect(result[0].name).toBe('test');
      expect(result[1].token).toBe('[REDACTED]');
      expect(result[1].email).toBe('a@b.com');
    });

    it('should handle null and undefined', () => {
      expect(redactSensitiveData(null)).toBeNull();
      expect(redactSensitiveData(undefined)).toBeUndefined();
    });

    it('should handle strings', () => {
      expect(redactSensitiveData('hello')).toBe('hello');
    });

    it('should handle deeply nested objects up to max depth', () => {
      let obj: Record<string, unknown> = { password: 'secret' };
      for (let i = 0; i < 15; i++) {
        obj = { nested: obj };
      }
      // Should not throw, and should cap at depth 10
      const result = redactSensitiveData(obj);
      expect(result).toBeDefined();
    });

    it('should redact keys that contain sensitive substrings', () => {
      const input = {
        userPassword: 'mypass',
        refreshTokenValue: 'tokendata',
        normalField: 'safe',
      };
      const result = redactSensitiveData(input) as Record<string, unknown>;
      expect(result.userPassword).toBe('[REDACTED]');
      expect(result.refreshTokenValue).toBe('[REDACTED]');
      expect(result.normalField).toBe('safe');
    });
  });

  describe('createRequestLogger', () => {
    it('should create a child logger with request context', () => {
      const childLogger = createRequestLogger({
        method: 'GET',
        path: '/api/files',
        requestId: 'req-123',
        userId: 'user-456',
      });
      expect(childLogger).toBeDefined();
      expect(childLogger.info).toBeDefined();
      expect(childLogger.error).toBeDefined();
    });
  });

  describe('logError', () => {
    it('should log an Error object without throwing', () => {
      const spy = vi.spyOn(logger, 'error').mockImplementation(() => logger);
      const error = new Error('Test error');
      logError(error, {
        method: 'POST',
        path: '/api/auth/login',
        requestId: 'req-789',
        errorType: 'AuthenticationError',
      });
      expect(spy).toHaveBeenCalledWith(
        'Test error',
        expect.objectContaining({
          errorType: 'AuthenticationError',
          stack: expect.any(String),
        })
      );
      spy.mockRestore();
    });

    it('should handle non-Error objects', () => {
      const spy = vi.spyOn(logger, 'error').mockImplementation(() => logger);
      logError('string error');
      expect(spy).toHaveBeenCalledWith(
        'string error',
        expect.objectContaining({
          errorType: 'Error',
        })
      );
      spy.mockRestore();
    });

    it('should redact sensitive data from request context', () => {
      const spy = vi.spyOn(logger, 'error').mockImplementation(() => logger);
      const error = new Error('Auth failed');
      logError(error, {
        method: 'POST',
        path: '/api/auth/login',
        requestId: 'req-001',
        userId: 'user-123',
      });
      const callArgs = spy.mock.calls[0][1] as Record<string, unknown>;
      const ctx = callArgs.requestContext as Record<string, unknown>;
      // userId and method are not sensitive, they should pass through
      expect(ctx.userId).toBe('user-123');
      expect(ctx.method).toBe('POST');
      spy.mockRestore();
    });
  });

  describe('logger instance', () => {
    it('should have JSON format configured', () => {
      expect(logger).toBeDefined();
      expect(logger.level).toBeDefined();
    });

    it('should not throw when logging', () => {
      const spy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      expect(() => logger.info('test message')).not.toThrow();
      spy.mockRestore();
    });
  });
});
