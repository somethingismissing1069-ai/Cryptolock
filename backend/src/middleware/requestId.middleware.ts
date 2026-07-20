import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Middleware that generates or extracts an X-Request-Id header on each request
 * and includes it in all responses for traceability.
 *
 * If the incoming request already contains a valid X-Request-Id header,
 * it is preserved. Otherwise, a new UUID v4 is generated.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const existingId = req.headers[REQUEST_ID_HEADER] as string | undefined;
  const requestId = existingId && existingId.trim().length > 0 ? existingId.trim() : uuidv4();

  // Attach to request for use by downstream handlers and logging
  req.headers[REQUEST_ID_HEADER] = requestId;

  // Set on response so it's included in all outgoing responses
  res.setHeader('X-Request-Id', requestId);

  next();
}
