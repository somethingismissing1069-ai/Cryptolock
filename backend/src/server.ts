/**
 * CryptoLock Backend Server Entry Point
 *
 * Initializes environment configuration, database connection, storage provider,
 * services with dependency injection, and starts the Express server.
 * Implements graceful shutdown on SIGTERM/SIGINT signals.
 *
 * Requirements: 18.3, 16.3
 */

// 1. Import env config — triggers validation immediately on load.
//    If any required variable is missing/empty, the process exits here.
import { env } from './config/env';

import { connectDatabase, disconnectDatabase } from './config/database';
import { seedSuperAdmin } from './config/seed';
import { createStorageProvider, IStorageProvider } from './storage';
import { createApp } from './app';
import logger from './utils/logger';
import http from 'http';

/**
 * Starts the CryptoLock backend server.
 * Orchestrates initialization of all dependencies in the correct order.
 */
async function startServer(): Promise<void> {
  let server: http.Server | undefined;
  let storageProvider: IStorageProvider | undefined;

  try {
    // 2. Connect to database
    logger.info('Connecting to database...');
    await connectDatabase();
    logger.info('Database connection established');

    // 3. Seed Super Admin account (if configured)
    await seedSuperAdmin();

    // 4. Initialize storage provider
    logger.info('Initializing storage provider...', { storagePath: env.STORAGE_PATH });
    storageProvider = await createStorageProvider(env.STORAGE_PATH);
    logger.info('Storage provider initialized');

    // 5. Create Express app
    const app = createApp();

    // 6. Start listening on configured port
    const port = parseInt(env.PORT, 10);
    server = app.listen(port, () => {
      logger.info('CryptoLock server started', {
        port,
        environment: process.env.NODE_ENV || 'development',
        logLevel: env.LOG_LEVEL,
      });
    });

    // 7. Register graceful shutdown handlers
    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}. Starting graceful shutdown...`);

      // Stop accepting new connections
      if (server) {
        server.close((err) => {
          if (err) {
            logger.error('Error closing HTTP server', { error: err.message });
          } else {
            logger.info('HTTP server closed');
          }
        });
      }

      // Disconnect from database
      try {
        await disconnectDatabase();
        logger.info('Database disconnected');
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        logger.error('Error disconnecting database', { error: message });
      }

      logger.info('Graceful shutdown complete');
      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to start server', { error: message });
    process.exit(1);
  }
}

startServer();
