import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import { EncryptionService, EncryptionError, DecryptionError } from './encryption.service';

// Valid 64-character hex string (256-bit master key)
const VALID_MASTER_KEY = crypto.randomBytes(32).toString('hex');

describe('EncryptionService', () => {
  describe('constructor', () => {
    it('should initialize with a valid 64-char hex master key', () => {
      expect(() => new EncryptionService(VALID_MASTER_KEY)).not.toThrow();
    });

    it('should throw EncryptionError if master key is empty', () => {
      expect(() => new EncryptionService('')).toThrow(EncryptionError);
      expect(() => new EncryptionService('')).toThrow(
        'Master encryption key is not available'
      );
    });

    it('should throw EncryptionError if master key is not 64 characters', () => {
      expect(() => new EncryptionService('abc123')).toThrow(EncryptionError);
      expect(() => new EncryptionService('abc123')).toThrow(
        'Master key must be a 64-character hex string'
      );
    });

    it('should throw EncryptionError if master key contains non-hex characters', () => {
      const invalidKey = 'g'.repeat(64); // 'g' is not a valid hex char
      expect(() => new EncryptionService(invalidKey)).toThrow(EncryptionError);
    });

    it('should throw EncryptionError if master key is undefined/null', () => {
      expect(() => new EncryptionService(undefined as unknown as string)).toThrow(EncryptionError);
      expect(() => new EncryptionService(null as unknown as string)).toThrow(EncryptionError);
    });
  });

  describe('encrypt', () => {
    it('should encrypt plaintext and return EncryptionResult', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.from('Hello, CryptoLock!');

      const result = await service.encrypt(plaintext);

      expect(result.encryptedData).toBeInstanceOf(Buffer);
      expect(result.encryptedKey).toBeDefined();
      expect(result.encryptedIv).toBeDefined();
      expect(result.authTag).toBeDefined();
      expect(result.algorithm).toBe('aes-256-gcm');
    });

    it('should produce encrypted data different from plaintext', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.from('Sensitive file content here');

      const result = await service.encrypt(plaintext);

      expect(result.encryptedData.equals(plaintext)).toBe(false);
    });

    it('should produce different encrypted keys/IVs for each encryption', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.from('Same content');

      const result1 = await service.encrypt(plaintext);
      const result2 = await service.encrypt(plaintext);

      // Different per-file keys (envelope-encrypted) should differ
      expect(result1.encryptedKey).not.toBe(result2.encryptedKey);
      expect(result1.encryptedIv).not.toBe(result2.encryptedIv);
    });

    it('should handle empty buffer encryption', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.alloc(0);

      const result = await service.encrypt(plaintext);

      expect(result.encryptedData).toBeInstanceOf(Buffer);
      expect(result.algorithm).toBe('aes-256-gcm');
    });

    it('should envelope-encrypt the key (not store raw key)', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.from('test');

      const result = await service.encrypt(plaintext);

      // The encrypted key should be in iv:encrypted:tag format (base64 parts separated by colons)
      const parts = result.encryptedKey.split(':');
      expect(parts.length).toBe(3);
    });
  });

  describe('decrypt', () => {
    it('should decrypt encrypted content back to original plaintext', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.from('Hello, CryptoLock! This is a secret message.');

      const encrypted = await service.encrypt(plaintext);
      const decrypted = await service.decrypt(encrypted);

      expect(decrypted.equals(plaintext)).toBe(true);
    });

    it('should decrypt empty buffer correctly', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.alloc(0);

      const encrypted = await service.encrypt(plaintext);
      const decrypted = await service.decrypt(encrypted);

      expect(decrypted.equals(plaintext)).toBe(true);
    });

    it('should decrypt large content correctly', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = crypto.randomBytes(1024 * 100); // 100KB

      const encrypted = await service.encrypt(plaintext);
      const decrypted = await service.decrypt(encrypted);

      expect(decrypted.equals(plaintext)).toBe(true);
    });

    it('should throw DecryptionError for corrupted auth tag', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.from('test data');

      const encrypted = await service.encrypt(plaintext);
      // Corrupt the auth tag
      encrypted.authTag = Buffer.from('corrupted_tag').toString('base64');

      await expect(service.decrypt(encrypted)).rejects.toThrow(DecryptionError);
    });

    it('should throw DecryptionError for corrupted encrypted key', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.from('test data');

      const encrypted = await service.encrypt(plaintext);
      // Corrupt the encrypted key
      encrypted.encryptedKey = 'invalid:data:format';

      await expect(service.decrypt(encrypted)).rejects.toThrow(DecryptionError);
    });

    it('should throw DecryptionError for invalid encrypted key format', async () => {
      const service = new EncryptionService(VALID_MASTER_KEY);
      const plaintext = Buffer.from('test data');

      const encrypted = await service.encrypt(plaintext);
      // Set invalid format (not 3 colon-separated parts)
      encrypted.encryptedKey = 'invalidformat';

      await expect(service.decrypt(encrypted)).rejects.toThrow(DecryptionError);
      await expect(service.decrypt(encrypted)).rejects.toThrow('Invalid encrypted data format');
    });

    it('should fail decryption with a different master key', async () => {
      const service1 = new EncryptionService(VALID_MASTER_KEY);
      const differentKey = crypto.randomBytes(32).toString('hex');
      const service2 = new EncryptionService(differentKey);

      const plaintext = Buffer.from('secret data');
      const encrypted = await service1.encrypt(plaintext);

      await expect(service2.decrypt(encrypted)).rejects.toThrow(DecryptionError);
    });
  });
});
