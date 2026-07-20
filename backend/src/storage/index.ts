/**
 * Storage module exports and factory function for dependency injection.
 * Provides a factory that creates and initializes the appropriate storage provider
 * based on configuration without requiring the consuming code to know the implementation.
 */

export { IStorageProvider, StorageIdentifier } from './storage.interface';
export { LocalStorageProvider, StorageError } from './local.storage';

import { IStorageProvider } from './storage.interface';
import { LocalStorageProvider } from './local.storage';

/**
 * Factory function that creates and initializes a storage provider.
 * Currently supports local filesystem storage.
 * Swap the implementation here to migrate to AWS S3, Azure Blob, etc.
 *
 * @param storagePath - The directory path for local file storage
 * @returns An initialized IStorageProvider ready for use
 * @throws StorageError if the storage directory is invalid or not writable
 */
export async function createStorageProvider(
  storagePath: string
): Promise<IStorageProvider> {
  const provider = new LocalStorageProvider(storagePath);
  await provider.initialize();
  return provider;
}
