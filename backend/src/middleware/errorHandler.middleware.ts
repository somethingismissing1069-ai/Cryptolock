import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errors';

/**
 * Global error handler middleware.
 * Returns a consistent JSON error structure: { error, message, statusCode }
 * with the request correlation ID (X-Request-Id).
 *
 * Security: No stack traces, file paths, DB queries, or crypto params are
 * ever leaked in the response body.
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.headers['x-request-id'] as string | undefined;

  // Determine if this is a known operational error
  if (err instanceof AppError && err.isOperational) {
    res.status(err.statusCode).json({
      error: err.error,
      message: err.message,
      statusCode: err.statusCode,
      ...(requestId && { requestId }),
    });
    return;
  }

  // Unknown/unexpected errors — return generic 500 with no sensitive details
  // Log full error details server-side (logger will be integrated separately)
  // Never expose stack traces, file paths, DB queries, or crypto params
  res.status(500).json({
    error: 'InternalServerError',
    message: 'An unexpected error occurred',
    statusCode: 500,
    ...(requestId && { requestId }),
  });
}
