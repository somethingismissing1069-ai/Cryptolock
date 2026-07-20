/**
 * File controller handling HTTP request/response for file operations.
 * Delegates business logic to FileService and returns appropriate JSON responses.
 *
 * Requirements: 15.6, 15.7, 15.8, 15.9, 15.10, 15.11
 */
import { Request, Response, NextFunction } from 'express';
import { FileService } from '../services/file.service';
import { FileRepository } from '../repositories/file.repository';
import { AuditRepository } from '../repositories/audit.repository';
import { EncryptionService } from '../services/encryption.service';
import { IStorageProvider, createStorageProvider } from '../storage/index';
import { fileListQuerySchema } from '../validators/file.validator';
import { ValidationError } from '../utils/errors';
import '../types';

// ─── Service Initialization ─────────────────────────────────────────────────

const fileRepository = new FileRepository();
const auditRepository = new AuditRepository();
const encryptionService = new EncryptionService(process.env.MASTER_ENCRYPTION_KEY || '');

// Lazy-initialized storage provider (async creation)
let storageProvider: IStorageProvider | null = null;
let storageInitPromise: Promise<IStorageProvider> | null = null;

async function getStorageProvider(): Promise<IStorageProvider> {
  if (storageProvider) {
    return storageProvider;
  }

  if (!storageInitPromise) {
    const storagePath = process.env.STORAGE_PATH || './uploads';
    storageInitPromise = createStorageProvider(storagePath).then((provider) => {
      storageProvider = provider;
      return provider;
    });
  }

  return storageInitPromise;
}

async function getFileService(): Promise<FileService> {
  const provider = await getStorageProvider();
  return new FileService(fileRepository, auditRepository, encryptionService, provider);
}

// ─── Controller Handlers ────────────────────────────────────────────────────

/**
 * POST /api/files/upload
 * Upload one or more files (multipart/form-data).
 * Returns 201 with array of upload results.
 */
export async function upload(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const ipAddress = req.ip || '0.0.0.0';
    const files = req.files as Express.Multer.File[];

    if (!files || files.length === 0) {
      throw new ValidationError('No files provided for upload');
    }

    const fileService = await getFileService();
    const results = await fileService.upload(userId, files, ipAddress);

    res.status(201).json({ files: results });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/files
 * List files for the authenticated user with optional search, sort, and pagination.
 * Query params: search, sortBy, sortOrder, page, pageSize
 */
export async function listFiles(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;

    // Validate and parse query parameters
    const parseResult = fileListQuerySchema.safeParse(req.query);
    if (!parseResult.success) {
      throw new ValidationError('Invalid query parameters');
    }

    const { search, sortBy, sortOrder, page, pageSize } = parseResult.data;

    const fileService = await getFileService();
    const result = await fileService.listFiles({
      userId,
      search,
      sortBy,
      sortOrder,
      page,
      pageSize,
    });

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/files/:id
 * Get file metadata by ID. Requires ownership.
 */
export async function getFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const fileId = req.params.id;

    const fileService = await getFileService();
    const file = await fileService.getFile(userId, fileId);

    res.status(200).json(file);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/files/:id/download
 * Download a file. Sets Content-Type and Content-Disposition headers.
 * Returns the decrypted file as a binary response.
 */
export async function downloadFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const fileId = req.params.id;
    const ipAddress = req.ip || '0.0.0.0';

    const fileService = await getFileService();
    const result = await fileService.downloadFile(userId, fileId, ipAddress);

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(result.filename)}"`);
    res.send(result.buffer);
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/files/:id
 * Rename a file. Requires ownership and valid filename in JSON body.
 */
export async function renameFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const fileId = req.params.id;
    const { filename } = req.body;

    const fileService = await getFileService();
    const updatedFile = await fileService.renameFile(userId, fileId, filename);

    res.status(200).json(updatedFile);
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/files/:id
 * Delete a file. Requires ownership.
 */
export async function deleteFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const fileId = req.params.id;
    const ipAddress = req.ip || '0.0.0.0';

    const fileService = await getFileService();
    await fileService.deleteFile(userId, fileId, ipAddress);

    res.status(200).json({ message: 'File deleted successfully' });
  } catch (error) {
    next(error);
  }
}
