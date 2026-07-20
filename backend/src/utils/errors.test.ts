import { describe, it, expect } from 'vitest';
import {
  AppError,
  ValidationError,
  AuthenticationError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  ServiceUnavailableError,
} from './errors';

describe('Custom Error Classes', () => {
  describe('AppError', () => {
    it('should create an error with all properties', () => {
      const error = new AppError('Something failed', 500, 'CustomError');
      expect(error.message).toBe('Something failed');
      expect(error.statusCode).toBe(500);
      expect(error.error).toBe('CustomError');
      expect(error.isOperational).toBe(true);
      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(AppError);
      expect(error.stack).toBeDefined();
    });

    it('should support non-operational flag', () => {
      const error = new AppError('Critical', 500, 'CriticalError', false);
      expect(error.isOperational).toBe(false);
    });
  });

  describe('ValidationError', () => {
    it('should default to 400 status and proper error type', () => {
      const error = new ValidationError();
      expect(error.statusCode).toBe(400);
      expect(error.error).toBe('ValidationError');
      expect(error.message).toBe('Validation failed');
      expect(error).toBeInstanceOf(AppError);
    });

    it('should accept a custom message', () => {
      const error = new ValidationError('Email is required');
      expect(error.message).toBe('Email is required');
    });
  });

  describe('AuthenticationError', () => {
    it('should default to 401 status', () => {
      const error = new AuthenticationError();
      expect(error.statusCode).toBe(401);
      expect(error.error).toBe('AuthenticationError');
      expect(error.message).toBe('Authentication required');
    });
  });

  describe('ForbiddenError', () => {
    it('should default to 403 status', () => {
      const error = new ForbiddenError();
      expect(error.statusCode).toBe(403);
      expect(error.error).toBe('ForbiddenError');
      expect(error.message).toBe('Access denied');
    });
  });

  describe('NotFoundError', () => {
    it('should default to 404 status', () => {
      const error = new NotFoundError();
      expect(error.statusCode).toBe(404);
      expect(error.error).toBe('NotFoundError');
      expect(error.message).toBe('Resource not found');
    });
  });

  describe('RateLimitError', () => {
    it('should default to 429 status', () => {
      const error = new RateLimitError();
      expect(error.statusCode).toBe(429);
      expect(error.error).toBe('RateLimitError');
      expect(error.message).toBe('Too many requests. Please try again later.');
    });
  });

  describe('ServiceUnavailableError', () => {
    it('should default to 503 status', () => {
      const error = new ServiceUnavailableError();
      expect(error.statusCode).toBe(503);
      expect(error.error).toBe('ServiceUnavailableError');
      expect(error.message).toBe('Service temporarily unavailable');
    });
  });
});
