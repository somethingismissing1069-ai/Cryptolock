import { PrismaClient } from '@prisma/client';

/**
 * Singleton PrismaClient instance for database access.
 * Handles connection error logging and graceful shutdown.
 */

let prisma: PrismaClient;

function createPrismaClient(): PrismaClient {
  const client = new PrismaClient({
    log: [
      { level: 'error', emit: 'stdout' },
      { level: 'warn', emit: 'stdout' },
    ],
  });

  return client;
}

/**
 * Returns the singleton PrismaClient instance.
 * Creates the instance on first call.
 */
export function getPrismaClient(): PrismaClient {
  if (!prisma) {
    prisma = createPrismaClient();
  }
  return prisma;
}

/**
 * Connects to the database and verifies the connection is healthy.
 * Throws if the database is unreachable.
 */
export async function connectDatabase(): Promise<void> {
  const client = getPrismaClient();
  try {
    await client.$connect();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database connection error';
    console.error(`[Database] Failed to connect: ${message}`);
    throw error;
  }
}

/**
 * Disconnects from the database gracefully.
 * Should be called during application shutdown.
 */
export async function disconnectDatabase(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
  }
}

/**
 * Registers graceful shutdown hooks for SIGINT and SIGTERM.
 * Ensures the database connection is closed cleanly on process exit.
 */
export function registerShutdownHooks(): void {
  const shutdown = async (signal: string) => {
    console.log(`[Database] Received ${signal}. Disconnecting...`);
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

// Default export for convenience
export default getPrismaClient();
