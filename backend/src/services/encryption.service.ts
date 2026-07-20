/**
 * Encryption service implementing IEncryptionService interface.
 * Provides AES-256-GCM encryption with per-file keys and envelope encryption
 * using a master key loaded from environment variables.
 *
 * Security considerations:
 * - Per-file unique keys generated via CSPRNG (crypto.randomBytes)
 * - Per-file unique IVs generated via CSPRNG
 * - AES-256-GCM for authenticated encryption (integrity + confidentiality)
 * - Envelope encryption: file keys encrypted with master key before storage
 * - Master key validated at construction (must be 64 hex chars = 256 bits)
 * - Plaintext never written to disk
 */
import crypto from 'crypto';
import { AppError } from '../utils/errors';

// ─── Constants ──────────────────────────────────────────────────────────────

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16;  // 128 bits

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface EncryptionResult {
  encryptedData: Buffer;
  encryptedKey: string;    // Base64-encoded, master-key-encrypted AES key
  encryptedIv: string;     // Base64-encoded, master-key-encrypted IV
  authTag: string;         // GCM authentication tag (Base64)
  algorithm: string;       // "aes-256-gcm"
}

export interface DecryptionInput {
  encryptedData: Buffer;
  encryptedKey: string;
  encryptedIv: string;
  authTag: string;
  algorithm: string;
}

export interface IEncryptionService {
  /**
   * Encrypt file content with a new per-file AES-256-GCM key.
   * Key and IV are encrypted with the master key before returning.
   * @throws EncryptionError if master key unavailable or encryption fails
   */
  encrypt(plaintext: Buffer): Promise<EncryptionResult>;

  /**
   * Decrypt file content using stored (master-key-encrypted) key and IV.
   * @throws DecryptionError if key/IV corrupted, data tampered, or master key unavailable
   */
  decrypt(input: DecryptionInput): Promise<Buffer>;
}

// ─── Custom Error Classes ───────────────────────────────────────────────────

export class EncryptionError extends AppError {
  constructor(message: string = 'Encryption failed') {
    super(message, 500, 'EncryptionError');
  }
}

export class DecryptionError extends AppError {
  constructor(message: string = 'Decryption failed') {
    super(message, 500, 'DecryptionError');
  }
}

// ─── Encryption Service Implementation ─────────────────────────────────────

export class EncryptionService implements IEncryptionService {
  private masterKey: Buffer;

  constructor(masterKeyHex: string) {
    if (!masterKeyHex) {
      throw new EncryptionError(
        'Master encryption key is not available. Set MASTER_ENCRYPTION_KEY environment variable.'
      );
    }

    if (masterKeyHex.length !== 64 || !/^[0-9a-fA-F]+$/.test(masterKeyHex)) {
      throw new EncryptionError(
        'Master key must be a 64-character hex string (256 bits)'
      );
    }

    this.masterKey = Buffer.from(masterKeyHex, 'hex');
  }

  /**
   * Encrypt file content with a unique per-file AES-256-GCM key.
   * Generates a new 32-byte key and 16-byte IV using CSPRNG.
   * The key and IV are envelope-encrypted with the master key before returning.
   */
  async encrypt(plaintext: Buffer): Promise<EncryptionResult> {
    try {
      // Generate per-file key and IV using CSPRNG
      const fileKey = crypto.randomBytes(KEY_LENGTH);
      const iv = crypto.randomBytes(IV_LENGTH);

      // Encrypt file content with AES-256-GCM
      const cipher = crypto.createCipheriv(ALGORITHM, fileKey, iv);
      const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      const authTag = cipher.getAuthTag();

      // Envelope-encrypt the file key and IV with the master key
      const encryptedKey = this.encryptWithMasterKey(fileKey);
      const encryptedIv = this.encryptWithMasterKey(iv);

      return {
        encryptedData: encrypted,
        encryptedKey,
        encryptedIv,
        authTag: authTag.toString('base64'),
        algorithm: ALGORITHM,
      };
    } catch (error) {
      if (error instanceof EncryptionError) {
        throw error;
      }
      throw new EncryptionError(
        `Encryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Decrypt file content using stored (master-key-encrypted) key and IV.
   * Decrypts the key and IV with the master key, then decrypts the file content
   * using AES-256-GCM with auth tag verification.
   */
  async decrypt(input: DecryptionInput): Promise<Buffer> {
    try {
      // Decrypt the file key and IV using the master key
      const fileKey = this.decryptWithMasterKey(input.encryptedKey);
      const iv = this.decryptWithMasterKey(input.encryptedIv);
      const authTag = Buffer.from(input.authTag, 'base64');

      // Decrypt file content with AES-256-GCM
      const decipher = crypto.createDecipheriv(ALGORITHM, fileKey, iv);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([
        decipher.update(input.encryptedData),
        decipher.final(),
      ]);

      return decrypted;
    } catch (error) {
      if (error instanceof DecryptionError) {
        throw error;
      }
      throw new DecryptionError(
        `Decryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Encrypt data with the master key using AES-256-GCM.
   * Returns a string in the format: iv:encrypted:authTag (all base64-encoded).
   */
  private encryptWithMasterKey(data: Buffer): string {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, this.masterKey, iv);
    const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
    const tag = cipher.getAuthTag();

    // Format: iv:encrypted:authTag (all base64)
    return `${iv.toString('base64')}:${encrypted.toString('base64')}:${tag.toString('base64')}`;
  }

  /**
   * Decrypt data with the master key using AES-256-GCM.
   * Parses the iv:encrypted:authTag format and decrypts.
   */
  private decryptWithMasterKey(encoded: string): Buffer {
    const parts = encoded.split(':');
    if (parts.length !== 3) {
      throw new DecryptionError('Invalid encrypted data format');
    }

    const [ivB64, encB64, tagB64] = parts;
    const iv = Buffer.from(ivB64, 'base64');
    const encrypted = Buffer.from(encB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');

    const decipher = crypto.createDecipheriv(ALGORITHM, this.masterKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }
}
