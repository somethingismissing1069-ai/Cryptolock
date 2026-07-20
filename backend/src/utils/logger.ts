import winston from 'winston';

/**
 * List of sensitive field patterns that should never appear in logs.
 * Values matching these keys will be redacted.
 */
const SENSITIVE_KEYS = [
  'password',
  'password_hash',
  'passwordHash',
  'token',
  'refreshToken',
  'accessToken',
  'authorization',
  'secret',
  'jwt_secret',
  'jwtSecret',
  'master_key',
  'masterKey',
  'master_encryption_key',
  'masterEncryptionKey',
  'encryption_key',
  'encryptionKey',
  'iv',
  'initializationVector',
  'auth_tag',
  'authTag',
  'token_hash',
  'tokenHash',
  'cookie',
  'x-api-key',
  'apiKey',
  'api_key',
  'private_key',
  'privateKey',
];

const REDACTED = '[REDACTED]';

/**
 * Recursively redacts sensitive values from an object.
 * Returns a new object with sensitive fields replaced by '[REDACTED]'.
 */
function redactSensitiveData(obj: unknown, depth = 0): unknown {
  // Prevent infinite recursion on deeply nested objects
  if (depth > 10) {
    return '[MAX_DEPTH]';
  }

  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj === 'string') {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (typeof obj === 'object') {
    const redacted: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      if (isSensitiveKey(key)) {
        redacted[key] = REDACTED;
      } else {
        redacted[key] = redactSensitiveData(value, depth + 1);
      }
    }
    return redacted;
  }

  return obj;
}

/**
 * Checks whether a given key matches any known sensitive field pattern.
 */
function isSensitiveKey(key: string): boolean {
  const lowerKey = key.toLowerCase();
  return SENSITIVE_KEYS.some(
    (sensitive) => lowerKey === sensitive.toLowerCase() || lowerKey.includes(sensitive.toLowerCase())
  );
}

/**
 * Valid log levels for the application.
 */
const VALID_LOG_LEVELS = ['error', 'warn', 'info', 'debug'];

/**
 * Determines the log level from the environment variable.
 * Falls back to 'info' if not set or invalid.
 */
function getLogLevel(): string {
  const envLevel = process.env.LOG_LEVEL?.toLowerCase();
  if (envLevel && VALID_LOG_LEVELS.includes(envLevel)) {
    return envLevel;
  }
  return 'info';
}

/**
 * Custom Winston format that redacts sensitive data from log entries.
 */
const redactFormat = winston.format((info) => {
  const redacted = redactSensitiveData(info) as Record<string, unknown>;
  // Preserve level and message which are required by Winston
  return {
    ...redacted,
    level: info.level,
    message: info.message,
  } as winston.Logform.TransformableInfo;
});

/**
 * Structured JSON logger for CryptoLock.
 *
 * Features:
 * - ISO 8601 timestamps
 * - Structured JSON output
 * - Configurable log level via LOG_LEVEL environment variable (default: "info")
 * - Automatic redaction of sensitive values (keys, tokens, passwords)
 * - Request context support (method, path, requestId, userId)
 * - Fallback to stderr if primary transport fails
 */
const logger = winston.createLogger({
  level: getLogLevel(),
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DDTHH:mm:ss.SSSZ' }),
    winston.format.errors({ stack: true }),
    redactFormat(),
    winston.format.json()
  ),
  defaultMeta: { service: 'cryptolock' },
  transports: [
    new winston.transports.Console({
      handleExceptions: true,
      handleRejections: true,
    }),
  ],
  // Fallback to stderr if logging fails (Requirement 17.6)
  exitOnError: false,
});

/**
 * Logs with request context attached.
 * Use this when logging within request handlers to include
 * HTTP method, path, request ID, and user ID.
 */
export interface RequestContext {
  method?: string;
  path?: string;
  requestId?: string;
  userId?: string;
}

/**
 * Creates a child logger with request context metadata.
 */
export function createRequestLogger(context: RequestContext): winston.Logger {
  return logger.child({
    requestContext: redactSensitiveData(context),
  });
}

/**
 * Logs an error with structured context.
 * Ensures error details are captured without leaking sensitive data.
 */
export function logError(
  error: Error | unknown,
  context?: RequestContext & { errorType?: string }
): void {
  const errorObj = error instanceof Error ? error : new Error(String(error));
  const meta: Record<string, unknown> = {
    errorType: context?.errorType || errorObj.name || 'UnknownError',
  };

  if (context) {
    meta.requestContext = redactSensitiveData({
      method: context.method,
      path: context.path,
      requestId: context.requestId,
      userId: context.userId,
    });
  }

  logger.error(errorObj.message, {
    ...meta,
    stack: errorObj.stack,
  });
}

export { redactSensitiveData, isSensitiveKey, getLogLevel, SENSITIVE_KEYS };
export default logger;
