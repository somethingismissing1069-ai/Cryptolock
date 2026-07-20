/**
 * Validation middleware for CryptoLock.
 * Validates request bodies against Zod schemas and rejects requests
 * with unexpected Content-Type headers.
 *
 * Requirements: 11.7, 11.8, 11.9
 */
import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';

/**
 * Options for the validation middleware.
 */
export interface ValidationOptions {
  /**
   * Expected Content-Type header value.
   * If specified, requests without a matching Content-Type will be rejected.
   * Common values: 'application/json', 'multipart/form-data'
   */
  contentType?: 'application/json' | 'multipart/form-data';

  /**
   * Source of the data to validate.
   * - 'body' (default): validates req.body
   * - 'query': validates req.query
   */
  source?: 'body' | 'query';
}

/**
 * Creates an Express middleware that validates the request body against
 * the provided Zod schema. On success, replaces req.body with the parsed
 * (validated and transformed) data and calls next(). On failure, returns
 * a 400 response with field-level error details.
 *
 * Optionally checks the Content-Type header against expected values.
 *
 * @param schema - A Zod schema to validate req.body against
 * @param options - Optional configuration for Content-Type checking
 * @returns Express middleware function
 */
export function validate(schema: ZodSchema, options?: ValidationOptions) {
  return (req: Request, res: Response, next: NextFunction): void => {
    // Check Content-Type header if specified
    if (options?.contentType) {
      const contentType = req.headers['content-type'] || '';

      if (!contentType.startsWith(options.contentType)) {
        res.status(400).json({
          error: 'ValidationError',
          message: `Expected Content-Type: ${options.contentType}`,
          statusCode: 400,
        });
        return;
      }
    }

    // Determine the source of data to validate
    const source = options?.source || 'body';
    const data = source === 'query' ? req.query : req.body;

    // Parse and validate data against the schema
    const result = schema.safeParse(data);

    if (!result.success) {
      const details = formatZodErrors(result.error);

      res.status(400).json({
        error: 'ValidationError',
        message: 'Validation failed',
        statusCode: 400,
        details,
      });
      return;
    }

    // Replace the source with the validated/parsed data
    if (source === 'query') {
      (req as any).query = result.data;
    } else {
      req.body = result.data;
    }
    next();
  };
}

/**
 * Formats Zod validation errors into a field-level error array.
 * Each entry includes the field path, the error message, and the error code.
 */
function formatZodErrors(error: ZodError): Array<{ field: string; message: string; code: string }> {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || '_root',
    message: issue.message,
    code: issue.code,
  }));
}
