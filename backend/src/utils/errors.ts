/**
 * Custom error classes for CryptoLock application.
 * All errors extend AppError which provides a consistent structure
 * with HTTP status codes and error type identifiers.
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly error: string;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode: number, error: string, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.error = error;
    this.isOperational = isOperational;

    // Maintain proper prototype chain
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message: string = 'Validation failed') {
    super(message, 400, 'ValidationError');
  }
}

export class AuthenticationError extends AppError {
  constructor(message: string = 'Authentication required') {
    super(message, 401, 'AuthenticationError');
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Access denied') {
    super(message, 403, 'ForbiddenError');
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = 'Resource not found') {
    super(message, 404, 'NotFoundError');
  }
}

export class RateLimitError extends AppError {
  constructor(message: string = 'Too many requests. Please try again later.') {
    super(message, 429, 'RateLimitError');
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message: string = 'Service temporarily unavailable') {
    super(message, 503, 'ServiceUnavailableError');
  }
}
