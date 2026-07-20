/**
 * Admin File Service for CryptoLock.
 * Provides paginated, searchable file listing for the admin panel.
 *
 * Security considerations:
 * - Excludes encryption keys, IVs, auth tags, and storage paths from responses
 * - Uses Prisma `select` to ensure sensitive fields never leave the database layer
 */
import { getPrismaClient } from '../config/database';
import { PAGINATION_DEFAULTS } from '../config/constants';

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface FileListQuery {
  search?: string;
  userId?: string;
  sortBy?: 'name' | 'size' | 'date' | 'owner';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface FileListItem {
  id: string;
  originalFilename: string;
  fileSize: bigint;
  mimeType: string;
  createdAt: Date;
  ownerEmail: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface IAdminFileService {
  getFiles(query: FileListQuery): Promise<PaginatedResult<FileListItem>>;
}

// ─── Admin File Service Implementation ──────────────────────────────────────

export class AdminFileService implements IAdminFileService {
  private get prisma() {
    return getPrismaClient();
  }

  /**
   * Get a paginated list of files with optional search and filtering.
   * - Search: case-insensitive substring match on originalFilename
   * - Filter: by userId
   * - Sort: by name, size, date, or owner (email)
   * - Pagination: default 20, max 100
   * - Excludes sensitive fields (encryptionKey, iv, authTag, storagePath)
   */
  async getFiles(query: FileListQuery): Promise<PaginatedResult<FileListItem>> {
    const {
      search,
      userId,
      sortBy = 'date',
      sortOrder = 'desc',
      page = 1,
      pageSize: rawPageSize,
    } = query;

    // Clamp page size to valid range
    const pageSize = Math.min(
      Math.max(rawPageSize ?? PAGINATION_DEFAULTS.pageSize, PAGINATION_DEFAULTS.minPageSize),
      PAGINATION_DEFAULTS.maxPageSize,
    );

    // Ensure page is at least 1
    const currentPage = Math.max(page, 1);

    // Build where clause
    const where: Record<string, unknown> = {};

    if (search) {
      where.originalFilename = {
        contains: search,
        mode: 'insensitive',
      };
    }

    if (userId) {
      where.userId = userId;
    }

    // Map sort field to Prisma orderBy
    const orderBy = this.buildOrderBy(sortBy, sortOrder);

    // Execute count and data queries in parallel
    const [total, files] = await Promise.all([
      this.prisma.file.count({ where }),
      this.prisma.file.findMany({
        where,
        orderBy,
        skip: (currentPage - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          originalFilename: true,
          fileSize: true,
          mimeType: true,
          createdAt: true,
          user: {
            select: {
              email: true,
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / pageSize);

    // Map results to FileListItem (flatten user relation to ownerEmail)
    const data: FileListItem[] = files.map((file) => ({
      id: file.id,
      originalFilename: file.originalFilename,
      fileSize: file.fileSize,
      mimeType: file.mimeType,
      createdAt: file.createdAt,
      ownerEmail: file.user.email,
    }));

    return {
      data,
      total,
      page: currentPage,
      pageSize,
      totalPages,
    };
  }

  // ─── Private Methods ────────────────────────────────────────────────────────

  /**
   * Build the Prisma orderBy clause based on sortBy field.
   * For 'owner', sorts by the related user's email.
   */
  private buildOrderBy(
    sortBy: string,
    sortOrder: 'asc' | 'desc',
  ): Record<string, unknown> {
    switch (sortBy) {
      case 'name':
        return { originalFilename: sortOrder };
      case 'size':
        return { fileSize: sortOrder };
      case 'owner':
        return { user: { email: sortOrder } };
      case 'date':
      default:
        return { createdAt: sortOrder };
    }
  }
}
