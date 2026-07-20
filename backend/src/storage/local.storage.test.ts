import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';
import { LocalStorageProvider, StorageError } from './local.storage';

describe('LocalStorageProvider', () => {
  let tempDir: string;
  let provider: LocalStorageProvider;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cryptolock-test-'));
    provider = new LocalStorageProvider(tempDir);
    await provider.initialize();
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Cleanup best-effort
    }
  });

  describe('initialize', () => {
    it('should initialize successfully with a valid writable directory', async () => {
      const newProvider = new LocalStorageProvider(tempDir);
      await expect(newProvider.initialize()).resolves.not.toThrow();
    });

    it('should throw StorageError if directory does not exist', async () => {
      const newProvider = new LocalStorageProvider('/nonexistent/path/that/does/not/exist');
      await expect(newProvider.initialize()).rejects.toThrow(StorageError);
      await expect(newProvider.initialize()).rejects.toThrow('Storage directory does not exist');
    });

    it('should throw StorageError if path is a file, not a directory', async () => {
      const filePath = path.join(tempDir, 'not-a-dir');
      await fs.writeFile(filePath, 'data');
      const newProvider = new LocalStorageProvider(filePath);
      await expect(newProvider.initialize()).rejects.toThrow(StorageError);
      await expect(newProvider.initialize()).rejects.toThrow('not a directory');
    });
  });

  describe('save', () => {
    it('should save data and return a valid StorageIdentifier', async () => {
      const data = Buffer.from('encrypted file content');
      const result = await provider.save(data);

      expect(result.id).toBeDefined();
      expect(result.path).toBeDefined();
      // UUID v4 format check
      expect(result.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
      expect(result.path).toBe(result.id);
    });

    it('should save data that can be read back from disk', async () => {
      const data = Buffer.from('test data for round trip');
      const result = await provider.save(data);

      const fullPath = path.join(tempDir, result.path);
      const readBack = await fs.readFile(fullPath);
      expect(readBack).toEqual(data);
    });

    it('should save empty buffer', async () => {
      const data = Buffer.alloc(0);
      const result = await provider.save(data);

      expect(result.id).toBeDefined();
      const fullPath = path.join(tempDir, result.path);
      const readBack = await fs.readFile(fullPath);
      expect(readBack.length).toBe(0);
    });

    it('should accept optional metadata without affecting storage', async () => {
      const data = Buffer.from('content with metadata');
      const result = await provider.save(data, { originalName: 'secret.pdf' });

      expect(result.id).toBeDefined();
      const readBack = await fs.readFile(path.join(tempDir, result.path));
      expect(readBack).toEqual(data);
    });

    it('should not leave temp files on success', async () => {
      const data = Buffer.from('clean save');
      await provider.save(data);

      const files = await fs.readdir(tempDir);
      expect(files.every((f) => !f.endsWith('.tmp'))).toBe(true);
    });

    it('should throw StorageError if provider is not initialized', async () => {
      const uninitProvider = new LocalStorageProvider(tempDir);
      await expect(
        uninitProvider.save(Buffer.from('data'))
      ).rejects.toThrow(StorageError);
      await expect(
        uninitProvider.save(Buffer.from('data'))
      ).rejects.toThrow('not been initialized');
    });
  });

  describe('retrieve', () => {
    it('should retrieve previously saved data', async () => {
      const data = Buffer.from('retrieve me');
      const { id } = await provider.save(data);

      const retrieved = await provider.retrieve(id);
      expect(retrieved).toEqual(data);
    });

    it('should throw StorageError when file does not exist', async () => {
      await expect(
        provider.retrieve('non-existent-id')
      ).rejects.toThrow(StorageError);
      await expect(
        provider.retrieve('non-existent-id')
      ).rejects.toThrow('File not found');
    });

    it('should retrieve empty buffer correctly', async () => {
      const data = Buffer.alloc(0);
      const { id } = await provider.save(data);

      const retrieved = await provider.retrieve(id);
      expect(retrieved.length).toBe(0);
    });
  });

  describe('delete', () => {
    it('should delete a previously saved file and return true', async () => {
      const data = Buffer.from('delete me');
      const { id } = await provider.save(data);

      const result = await provider.delete(id);
      expect(result).toBe(true);

      // Confirm file no longer exists
      const fullPath = path.join(tempDir, id);
      await expect(fs.access(fullPath)).rejects.toThrow();
    });

    it('should throw StorageError when file does not exist', async () => {
      await expect(
        provider.delete('non-existent-id')
      ).rejects.toThrow(StorageError);
      await expect(
        provider.delete('non-existent-id')
      ).rejects.toThrow('File not found');
    });
  });

  describe('exists', () => {
    it('should return true for a file that exists', async () => {
      const data = Buffer.from('check existence');
      const { id } = await provider.save(data);

      const result = await provider.exists(id);
      expect(result).toBe(true);
    });

    it('should return false for a file that does not exist', async () => {
      const result = await provider.exists('non-existent-id');
      expect(result).toBe(false);
    });

    it('should return false after a file is deleted', async () => {
      const data = Buffer.from('will be deleted');
      const { id } = await provider.save(data);

      await provider.delete(id);
      const result = await provider.exists(id);
      expect(result).toBe(false);
    });
  });

  describe('round-trip', () => {
    it('should save and retrieve identical data for binary content', async () => {
      const data = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe, 0xfd]);
      const { id } = await provider.save(data);
      const retrieved = await provider.retrieve(id);
      expect(retrieved).toEqual(data);
    });

    it('should save and retrieve a larger buffer', async () => {
      const data = Buffer.alloc(1024 * 100, 0xab); // 100KB
      const { id } = await provider.save(data);
      const retrieved = await provider.retrieve(id);
      expect(retrieved).toEqual(data);
    });
  });
});
