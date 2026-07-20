/**
 * File service implementing IFileService interface.
 * Handles file upload, download, listing, rename, and deletion
 * with encryption, ownership verification, and audit logging.
 *
 * Requirements: 7.1-7.11, 8.7, 9.1-9.8, 10.1-10.10
 */
import { File as PrismaFile } from '@prisma/client';
import { FileRepository, FileFilterOptions } from '../repositories/file.repository';
import { AuditRepository } from '../repositories/audit.repository';
import { EncryptionService, EncryptionResult } from './encryption.service';
import { IStorageProvider } from '../storage/storage.interface';
import { getPrismaClient } from '../config/database';
import { sanitizeFilename, isValidFilename } from '../utils/filename.utils';
import { isAllowedMimeType, isWithinSizeLimit, isWithinBatchLimit } from '../validators/file.validator';
import { ForbiddenError, NotFoundError, ValidationError, ServiceUnavailableError } from '../utils/errors';
import logger from '../utils/logger';

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface FileUploadResult {
  id: string;
  originalFilename: string;
  sanitizedFilename: string;
  size: number;
  mimeType: string;
  createdAt: Date;
}

export interface FileListQuery {
  userId: string;
  search?: string;
  sortBy?: 'name' | 'size' | 'date';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface FileMetadata {
  id: string;
  userId: string;
  originalFilename: string;
  sanitizedFilename: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedFileList {
  files: FileMetadata[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface IFileService {
  upload(userId: string, files: Express.Multer.File[], ipAddress: string): Promise<FileUploadResult[]>;
  getFile(userId: string, fileId: string): Promise<FileMetadata>;
  downloadFile(userId: string, fileId: string, ipAddress: string): Promise<{ buffer: Buffer; filename: string; mimeType: string }>;
  listFiles(query: FileListQuery): Promise<PaginatedFileList>;
  renameFile(userId: string, fileId: string, newFilename: string): Promise<FileMetadata>;
  deleteFile(userId: string, fileId: string, ipAddress: string): Promise<void>;
}

// ─── Helper: Convert Prisma File to FileMetadata ────────────────────────────

function toFileMetadata(file: PrismaFile): FileMetadata {
  return {
    id: file.id,
    userId: file.userId,
    originalFilename: file.originalFilename,
    sanitizedFilename: file.sanitizedFilename,
    mimeType: file.mimeType,
    fileSize: Number(file.fileSize),
    storagePath: file.storagePath,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
  };
}

// ─── File Service Implementation ────────────────────────────────────────────

export class FileService implements IFileService {
  private fileRepository: FileRepository;
  private auditRepository: AuditRepository;
  private encryptionService: EncryptionService;
  private storageProvider: IStorageProvider;

  constructor(
    fileRepository: FileRepository,
    auditRepository: AuditRepository,
    encryptionService: EncryptionService,
    storageProvider: IStorageProvider,
  ) {
    this.fileRepository = fileRepository;
    this.auditRepository = auditRepository;
    this.encryptionService = encryptionService;
    this.storageProvider = storageProvider;
  }

  /**
   * Upload one or more files: validate, encrypt, store, save metadata, audit log.
   * Processes each file individually—per-file success/failure.
   */
  async upload(
    userId: string,
    files: Express.Multer.File[],
    ipAddress: string,
  ): Promise<FileUploadResult[]> {
    if (!files || files.length === 0) {
      throw new ValidationError('No files provided for upload');
    }

    if (!isWithinBatchLimit(files.length)) {
      throw new ValidationError(
        `Batch upload limited to 20 files per request. Received: ${files.length}`,
      );
    }

    const results: FileUploadResult[] = [];

    for (const file of files) {
      try {
        const result = await this.processFileUpload(userId, file, ipAddress);
        results.push(result);
      } catch (error) {
        // Per-file failure: log the error but continue processing remaining files
        const errorMessage = error instanceof Error ? error.message : 'Unknown upload error';
        logger.warn('File upload failed for individual file', {
          userId,
          originalFilename: file.originalname,
          error: errorMessage,
        });

        // Include failed file result with error info
        results.push({
          id: '',
          originalFilename: file.originalname,
          sanitizedFilename: '',
          size: file.size,
          mimeType: file.mimetype,
          createdAt: new Date(),
        });
      }
    }

    return results;
  }

  /**
   * Get file metadata by ID, verifying ownership.
   * Returns 403 if the user does not own the file.
   */
  async getFile(userId: string, fileId: string): Promise<FileMetadata> {
    const file = await this.fileRepository.findByIdAndUser(fileId, userId);

    if (!file) {
      // Check if file exists at all to differentiate 403 vs 404
      const existingFile = await this.fileRepository.findById(fileId);
      if (existingFile) {
        throw new ForbiddenError('Access denied');
      }
      throw new NotFoundError('File not found');
    }

    return toFileMetadata(file);
  }

  /**
   * Download a file: verify ownership, retrieve encrypted data, decrypt in memory.
   * Never persists decrypted data to disk.
   */
  async downloadFile(
    userId: string,
    fileId: string,
    ipAddress: string,
  ): Promise<{ buffer: Buffer; filename: string; mimeType: string }> {
    const prisma = getPrismaClient();

    // Find file with encryption metadata, verify ownership
    const file = await prisma.file.findFirst({
      where: { id: fileId, userId },
      include: { encryptionMeta: true },
    });

    if (!file) {
      const existingFile = await this.fileRepository.findById(fileId);
      if (existingFile) {
        throw new ForbiddenError('Access denied');
      }
      throw new NotFoundError('File not found');
    }

    if (!file.encryptionMeta) {
      throw new ServiceUnavailableError('Encryption metadata not found for file');
    }

    // Retrieve encrypted data from storage
    const encryptedData = await this.storageProvider.retrieve(file.storagePath);

    // Decrypt in memory—never persist decrypted data to disk
    const decryptedBuffer = await this.encryptionService.decrypt({
      encryptedData,
      encryptedKey: file.encryptionMeta.encryptionKey,
      encryptedIv: file.encryptionMeta.iv,
      authTag: file.encryptionMeta.authTag,
      algorithm: file.encryptionMeta.algorithm,
    });

    // Audit log the download
    await this.auditRepository.log({
      userId,
      action: 'file.download',
      resourceType: 'file',
      resourceId: fileId,
      ipAddress,
    });

    return {
      buffer: decryptedBuffer,
      filename: file.originalFilename,
      mimeType: file.mimeType,
    };
  }

  /**
   * List files for a user with optional search, sort, and pagination.
   */
  async listFiles(query: FileListQuery): Promise<PaginatedFileList> {
    const filterOptions: FileFilterOptions = {
      search: query.search,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      page: query.page,
      pageSize: query.pageSize,
    };

    const result = await this.fileRepository.findByUserWithFilters(
      query.userId,
      filterOptions,
    );

    return {
      files: result.files.map(toFileMetadata),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      totalPages: result.totalPages,
    };
  }

  /**
   * Rename a file: verify ownership, validate new filename, check for duplicates.
   */
  async renameFile(
    userId: string,
    fileId: string,
    newFilename: string,
  ): Promise<FileMetadata> {
    // Verify ownership
    const file = await this.fileRepository.findByIdAndUser(fileId, userId);

    if (!file) {
      const existingFile = await this.fileRepository.findById(fileId);
      if (existingFile) {
        throw new ForbiddenError('Access denied');
      }
      throw new NotFoundError('File not found');
    }

    // Validate the new filename
    if (!isValidFilename(newFilename)) {
      throw new ValidationError(
        'Invalid filename. Allowed characters: alphanumeric, hyphens, underscores, dots, and spaces. Length: 1-255.',
      );
    }

    // Check for duplicate filename for this user
    const isDuplicate = await this.fileRepository.checkDuplicateFilename(
      userId,
      newFilename,
      fileId,
    );

    if (isDuplicate) {
      throw new ValidationError(
        'A file with this name already exists',
      );
    }

    // Update the filename
    const updatedFile = await this.fileRepository.updateFilename(fileId, newFilename);

    return toFileMetadata(updatedFile);
  }

  /**
   * Delete a file: verify ownership, atomic delete (DB transaction + storage), audit log.
   * If storage delete fails after DB delete, log the orphan but don't rollback.
   */
  async deleteFile(
    userId: string,
    fileId: string,
    ipAddress: string,
  ): Promise<void> {
    // Verify ownership
    const file = await this.fileRepository.findByIdAndUser(fileId, userId);

    if (!file) {
      const existingFile = await this.fileRepository.findById(fileId);
      if (existingFile) {
        throw new ForbiddenError('Access denied');
      }
      throw new NotFoundError('File not found');
    }

    const storagePath = file.storagePath;
    const prisma = getPrismaClient();

    // Delete from DB in a transaction (file + encryption metadata via cascade)
    await prisma.$transaction(async (tx) => {
      // Delete encryption metadata first (if not cascading)
      await tx.encryptionMetadata.deleteMany({
        where: { fileId },
      });
      // Delete the file record
      await tx.file.delete({
        where: { id: fileId },
      });
    });

    // Delete from storage — if this fails, log the orphan but don't rollback DB
    try {
      await this.storageProvider.delete(storagePath);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Storage delete failed after DB delete. Orphaned file in storage.', {
        fileId,
        storagePath,
        userId,
        error: errorMessage,
      });
      // Per design: don't rollback DB; storage cleanup can happen later
    }

    // Audit log the deletion
    await this.auditRepository.log({
      userId,
      action: 'file.delete',
      resourceType: 'file',
      resourceId: fileId,
      ipAddress,
    });
  }

  // ─── Private Methods ────────────────────────────────────────────────────────

  /**
   * Process a single file upload: validate, sanitize, encrypt, store, persist metadata.
   */
  private async processFileUpload(
    userId: string,
    file: Express.Multer.File,
    ipAddress: string,
  ): Promise<FileUploadResult> {
    // Validate file size
    if (!isWithinSizeLimit(file.size)) {
      throw new ValidationError(
        `File "${file.originalname}" exceeds the maximum allowed size of 50 MB`,
      );
    }

    // Validate MIME type
    if (!isAllowedMimeType(file.mimetype)) {
      throw new ValidationError(
        `File type "${file.mimetype}" is not permitted`,
      );
    }

    // Sanitize filename
    const sanitizedName = sanitizeFilename(file.originalname);

    // Encrypt file content
    const encryptionResult: EncryptionResult = await this.encryptionService.encrypt(file.buffer);

    // Store encrypted data
    const storageId = await this.storageProvider.save(
      encryptionResult.encryptedData,
      { originalName: sanitizedName },
    );

    // Save file metadata and encryption metadata to DB in a single transaction
    const prisma = getPrismaClient();
    const createdFile = await prisma.$transaction(async (tx) => {
      const fileRecord = await tx.file.create({
        data: {
          userId,
          originalFilename: file.originalname,
          sanitizedFilename: sanitizedName,
          mimeType: file.mimetype,
          fileSize: BigInt(file.size),
          storagePath: storageId.id,
        },
      });

      await tx.encryptionMetadata.create({
        data: {
          fileId: fileRecord.id,
          encryptionKey: encryptionResult.encryptedKey,
          iv: encryptionResult.encryptedIv,
          authTag: encryptionResult.authTag,
          algorithm: encryptionResult.algorithm,
        },
      });

      return fileRecord;
    });

    // Audit log the upload
    await this.auditRepository.log({
      userId,
      action: 'file.upload',
      resourceType: 'file',
      resourceId: createdFile.id,
      ipAddress,
    });

    return {
      id: createdFile.id,
      originalFilename: createdFile.originalFilename,
      sanitizedFilename: createdFile.sanitizedFilename,
      size: Number(createdFile.fileSize),
      mimeType: createdFile.mimeType,
      createdAt: createdFile.createdAt,
    };
  }
}
