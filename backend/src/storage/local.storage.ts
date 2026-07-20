import { promises as fs, constants as fsConstants } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { IStorageProvider, StorageIdentifier } from './storage.interface';
import { AppError } from '../utils/errors';
import logger from '../utils/logger';

/**
 * Storage-specific error class for distinguishing storage failures.
 */
export class StorageError extends AppError {
  constructor(message: string, statusCode: number = 500) {
    super(message, statusCode, 'StorageError');
  }
}

/**
 * Local filesystem storage provider implementing IStorageProvider.
 * Stores encrypted files in a configured directory using UUID v4 filenames.
 * Validates that the storage directory exists and is writable at initialization.
 */
export class LocalStorageProvider implements IStorageProvider {
  private readonly storagePath: string;
  private initialized: boolean = false;

  constructor(storagePath: string) {
    this.storagePath = path.resolve(storagePath);
  }

  /**
   * Validates that the storage directory exists and is writable.
   * Must be called before any storage operations.
   * @throws StorageError if directory does not exist or is not writable
   */
  async initialize(): Promise<void> {
    try {
      const stats = await fs.stat(this.storagePath);
      if (!stats.isDirectory()) {
        throw new StorageError(
          `Storage path is not a directory: ${this.storagePath}`
        );
      }
    } catch (error: unknown) {
      if (error instanceof StorageError) {
        throw error;
      }
      const err = error as NodeJS.ErrnoException;
      if (err.code === 'ENOENT') {
        throw new StorageError(
          `Storage directory does not exist: ${this.storagePath}`
        );
      }
      throw new StorageError(
        `Cannot access storage directory: ${err.message}`
      );
    }

    try {
      await fs.access(this.storagePath, fsConstants.W_OK);
    } catch {
      throw new StorageError(
        `Storage directory is not writable: ${this.storagePath}`
      );
    }

    this.initialized = true;
    logger.info('Local storage provider initialized', {
      storagePath: this.storagePath,
    });
  }

  /**
   * Ensures the provider has been initialized before operations.
   */
  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new StorageError(
        'Storage provider has not been initialized. Call initialize() first.'
      );
    }
  }

  /**
   * Save encrypted data to the local filesystem.
   * Uses a temporary file + rename pattern to prevent partial writes.
   */
  async save(
    data: Buffer,
    metadata?: { originalName?: string }
  ): Promise<StorageIdentifier> {
    this.ensureInitialized();

    const fileId = uuidv4();
    const relativePath = fileId;
    const fullPath = path.join(this.storagePath, relativePath);
    const tempPath = `${fullPath}.tmp`;

    try {
      // Write to a temporary file first to avoid partial writes
      await fs.writeFile(tempPath, data);

      // Atomically rename temp file to final path
      await fs.rename(tempPath, fullPath);

      logger.debug('File saved to storage', {
        fileId,
        size: data.length,
        originalName: metadata?.originalName,
      });

      return {
        id: fileId,
        path: relativePath,
      };
    } catch (error: unknown) {
      // Clean up the temporary file if it exists
      try {
        await fs.unlink(tempPath);
      } catch {
        // Temp file may not exist, ignore cleanup errors
      }

      const err = error as NodeJS.ErrnoException;

      if (err.code === 'ENOSPC') {
        throw new StorageError('Insufficient disk space to save file');
      }
      if (err.code === 'EACCES' || err.code === 'EPERM') {
        throw new StorageError('Permission denied: cannot write to storage directory');
      }

      throw new StorageError(`Failed to save file: ${err.message}`);
    }
  }

  /**
   * Retrieve a file by its storage identifier.
   * @throws StorageError if the file is not found
   */
  async retrieve(identifier: string): Promise<Buffer> {
    this.ensureInitialized();

    const fullPath = path.join(this.storagePath, identifier);

    try {
      const data = await fs.readFile(fullPath);
      return data;
    } catch (error: unknown) {
      const err = error as NodeJS.ErrnoException;

      if (err.code === 'ENOENT') {
        throw new StorageError(`File not found: ${identifier}`, 404);
      }
      if (err.code === 'EACCES' || err.code === 'EPERM') {
        throw new StorageError('Permission denied: cannot read file');
      }

      throw new StorageError(`Failed to retrieve file: ${err.message}`);
    }
  }

  /**
   * Delete a file by its storage identifier.
   * @throws StorageError if the file is not found or deletion fails
   */
  async delete(identifier: string): Promise<boolean> {
    this.ensureInitialized();

    const fullPath = path.join(this.storagePath, identifier);

    try {
      await fs.unlink(fullPath);
      logger.debug('File deleted from storage', { identifier });
      return true;
    } catch (error: unknown) {
      const err = error as NodeJS.ErrnoException;

      if (err.code === 'ENOENT') {
        throw new StorageError(`File not found: ${identifier}`, 404);
      }
      if (err.code === 'EACCES' || err.code === 'EPERM') {
        throw new StorageError('Permission denied: cannot delete file');
      }

      throw new StorageError(`Failed to delete file: ${err.message}`);
    }
  }

  /**
   * Check if a file exists in storage.
   * @returns true if the file exists, false otherwise
   */
  async exists(identifier: string): Promise<boolean> {
    this.ensureInitialized();

    const fullPath = path.join(this.storagePath, identifier);

    try {
      await fs.access(fullPath);
      return true;
    } catch {
      return false;
    }
  }
}
