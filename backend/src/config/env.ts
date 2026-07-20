import { z } from 'zod';
import dotenv from 'dotenv';

// Load .env file before validation
dotenv.config();

/**
 * Zod schema for validating all required environment variables.
 * Each variable must be present and non-empty.
 */
const envSchema = z.object({
  DATABASE_URL: z
    .string({ required_error: 'DATABASE_URL is required' })
    .min(1, 'DATABASE_URL must not be empty'),

  JWT_SECRET: z
    .string({ required_error: 'JWT_SECRET is required' })
    .min(1, 'JWT_SECRET must not be empty'),

  JWT_EXPIRY: z
    .string({ required_error: 'JWT_EXPIRY is required' })
    .min(1, 'JWT_EXPIRY must not be empty'),

  REFRESH_TOKEN_EXPIRY: z
    .string({ required_error: 'REFRESH_TOKEN_EXPIRY is required' })
    .min(1, 'REFRESH_TOKEN_EXPIRY must not be empty'),

  MASTER_ENCRYPTION_KEY: z
    .string({ required_error: 'MASTER_ENCRYPTION_KEY is required' })
    .min(1, 'MASTER_ENCRYPTION_KEY must not be empty'),

  CORS_ORIGIN: z
    .string({ required_error: 'CORS_ORIGIN is required' })
    .min(1, 'CORS_ORIGIN must not be empty'),

  LOG_LEVEL: z
    .string({ required_error: 'LOG_LEVEL is required' })
    .min(1, 'LOG_LEVEL must not be empty'),

  STORAGE_PATH: z
    .string({ required_error: 'STORAGE_PATH is required' })
    .min(1, 'STORAGE_PATH must not be empty'),

  PORT: z
    .string({ required_error: 'PORT is required' })
    .min(1, 'PORT must not be empty'),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates environment variables against the schema.
 * Returns the parsed and validated environment object on success.
 * Exits with non-zero code and stderr message if validation fails.
 */
function validateEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const missingVars = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`
    );

    process.stderr.write(
      `[CryptoLock] Environment validation failed. Missing or invalid variables:\n${missingVars.join('\n')}\n`
    );
    process.exit(1);
  }

  return result.data;
}

/**
 * Validated environment configuration.
 * Importing this module triggers validation at load time.
 * If any required variable is missing or empty, the process exits immediately.
 */
export const env: Env = validateEnv();
