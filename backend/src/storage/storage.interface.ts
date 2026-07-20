/**
 * Storage abstraction interface for CryptoLock.
 * Enables local filesystem storage with a path to cloud provider migration
 * (AWS S3, Azure Blob) without modifications to File_Service or Encryption_Engine.
 */

/**
 * Identifies a stored file within the storage layer.
 */
export interface StorageIdentifier {
  /** UUID v4 assigned to the stored file */
  id: string;
  /** Relative path within the storage root directory */
  path: string;
}

/**
 * Common interface for all storage provider implementations.
 * Implementations must handle disk/network errors gracefully
 * and never leave partial writes on failure.
 */
export interface IStorageProvider {
  /**
   * Save encrypted file data to storage.
   * @param data - The encrypted file buffer to store
   * @param metadata - Optional metadata (e.g., original filename for logging)
   * @returns Storage identifier for retrieval/deletion
   * @throws StorageError on disk full, permission denied, or write failure
   */
  save(data: Buffer, metadata?: { originalName?: string }): Promise<StorageIdentifier>;

  /**
   * Retrieve file data by storage identifier.
   * @param identifier - The UUID-based identifier returned by save()
   * @returns File buffer
   * @throws StorageError if file not found
   */
  retrieve(identifier: string): Promise<Buffer>;

  /**
   * Delete a file from storage.
   * @param identifier - The UUID-based identifier returned by save()
   * @returns true if deleted successfully
   * @throws StorageError if file not found or delete fails
   */
  delete(identifier: string): Promise<boolean>;

  /**
   * Check if a file exists in storage.
   * @param identifier - The UUID-based identifier returned by save()
   * @returns true if the file exists, false otherwise
   */
  exists(identifier: string): Promise<boolean>;
}
