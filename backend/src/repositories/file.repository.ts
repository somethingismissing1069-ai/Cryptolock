import { File } from '@prisma/client';
import { getPrismaClient } from '../config/database';
import { PAGINATION_DEFAULTS } from '../config/constants';

export interface CreateFileInput {
  userId: string;
  originalFilename: string;
  sanitizedFilename: string;
  mimeType: string;
  fileSize: bigint;
  storagePath: string;
}

export interface FileFilterOptions {
  search?: string;
  sortBy?: 'name' | 'size' | 'date';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface PaginatedFiles {
  files: File[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Repository for File data access using Prisma.
 * Handles CRUD operations, search, sort, and pagination for file records.
 */
export class FileRepository {
  private get prisma() {
    return getPrismaClient();
  }

  /**
   * Create a new file record in the database.
   */
  async create(input: CreateFileInput): Promise<File> {
    return this.prisma.file.create({
      data: {
        userId: input.userId,
        originalFilename: input.originalFilename,
        sanitizedFilename: input.sanitizedFilename,
        mimeType: input.mimeType,
        fileSize: input.fileSize,
        storagePath: input.storagePath,
      },
    });
  }

  /**
   * Find a file by its unique ID.
   * Returns null if no file exists with that ID.
   */
  async findById(id: string): Promise<File | null> {
    return this.prisma.file.findUnique({
      where: { id },
    });
  }

  /**
   * Find a file by ID that belongs to a specific user.
   * Returns null if not found or not owned by the user.
   */
  async findByIdAndUser(id: string, userId: string): Promise<File | null> {
    return this.prisma.file.findFirst({
      where: { id, userId },
    });
  }

  /**
   * List files for a user with optional search, sort, and pagination.
   * - Search: case-insensitive substring match on sanitizedFilename
   * - Sort: by name (sanitizedFilename), size (fileSize), or date (createdAt)
   * - Default sort: date descending
   * - Pagination: configurable page size (1-100, default 20)
   */
  async findByUserWithFilters(
    userId: string,
    options: FileFilterOptions = {},
  ): Promise<PaginatedFiles> {
    const {
      search,
      sortBy = 'date',
      sortOrder = 'desc',
      page = 1,
      pageSize: rawPageSize,
    } = options;

    // Clamp page size to valid range
    const pageSize = Math.min(
      Math.max(rawPageSize ?? PAGINATION_DEFAULTS.pageSize, PAGINATION_DEFAULTS.minPageSize),
      PAGINATION_DEFAULTS.maxPageSize,
    );

    // Ensure page is at least 1
    const currentPage = Math.max(page, 1);

    // Build where clause
    const where: Record<string, unknown> = { userId };

    if (search && search.length >= 1) {
      where.sanitizedFilename = {
        contains: search,
        mode: 'insensitive',
      };
    }

    // Map sort field to Prisma column
    const orderByField = this.mapSortField(sortBy);
    const orderBy = { [orderByField]: sortOrder };

    // Execute count and data queries in parallel
    const [total, files] = await Promise.all([
      this.prisma.file.count({ where }),
      this.prisma.file.findMany({
        where,
        orderBy,
        skip: (currentPage - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const totalPages = Math.ceil(total / pageSize);

    return {
      files,
      total,
      page: currentPage,
      pageSize,
      totalPages,
    };
  }

  /**
   * Update the filename (both original and sanitized) of a file.
   */
  async updateFilename(id: string, newFilename: string): Promise<File> {
    return this.prisma.file.update({
      where: { id },
      data: {
        originalFilename: newFilename,
        sanitizedFilename: newFilename,
      },
    });
  }

  /**
   * Delete a file record by ID.
   * Cascade will handle EncryptionMetadata deletion.
   */
  async delete(id: string): Promise<File> {
    return this.prisma.file.delete({
      where: { id },
    });
  }

  /**
   * Check if another file with the same sanitized filename exists for the user.
   * Optionally excludes a specific file ID (useful for rename operations).
   * Returns true if a duplicate exists.
   */
  async checkDuplicateFilename(
    userId: string,
    filename: string,
    excludeFileId?: string,
  ): Promise<boolean> {
    const where: Record<string, unknown> = {
      userId,
      sanitizedFilename: filename,
    };

    if (excludeFileId) {
      where.id = { not: excludeFileId };
    }

    const count = await this.prisma.file.count({ where });
    return count > 0;
  }

  /**
   * Calculate total storage used by a user (sum of all file sizes).
   * Returns BigInt representing total bytes.
   */
  async sumFileSizesByUser(userId: string): Promise<bigint> {
    const result = await this.prisma.file.aggregate({
      where: { userId },
      _sum: { fileSize: true },
    });

    return result._sum.fileSize ?? BigInt(0);
  }

  /**
   * Map sort field name to Prisma model field.
   */
  private mapSortField(sortBy: string): string {
    switch (sortBy) {
      case 'name':
        return 'sanitizedFilename';
      case 'size':
        return 'fileSize';
      case 'date':
      default:
        return 'createdAt';
    }
  }
}
