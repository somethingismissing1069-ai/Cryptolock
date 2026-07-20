/**
 * Admin User Service for CryptoLock.
 * Provides user management operations for the Super Admin panel:
 * - Paginated user listing with search, sort, file count and storage
 * - User detail retrieval
 * - User status management (enable/disable) with token revocation and audit logging
 *
 * Security: All responses exclude passwordHash and token data.
 */
import { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../config/database';
import { TokenRepository } from '../repositories/token.repository';
import { AuditRepository } from '../repositories/audit.repository';
import { NotFoundError } from '../utils/errors';

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface UserListQuery {
  search?: string;
  sortBy?: 'name' | 'email' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface UserListItem {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
  fileCount: number;
  totalStorage: bigint;
  status: string;
}

export interface UserDetail extends UserListItem {
  updatedAt: Date;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

// ─── Admin User Service Implementation ──────────────────────────────────────

export class AdminUserService {
  private prisma: PrismaClient;
  private tokenRepo: TokenRepository;
  private auditRepo: AuditRepository;

  constructor(tokenRepo: TokenRepository, auditRepo: AuditRepository) {
    this.prisma = getPrismaClient();
    this.tokenRepo = tokenRepo;
    this.auditRepo = auditRepo;
  }

  /**
   * Get a paginated list of users with search, sort, file count, and total storage.
   * Search is case-insensitive substring match on email or name.
   */
  async getUsers(query: UserListQuery): Promise<PaginatedResult<UserListItem>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE));
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const skip = (page - 1) * pageSize;

    // Build where clause for search
    const where = query.search
      ? {
          OR: [
            { email: { contains: query.search, mode: 'insensitive' as const } },
            { name: { contains: query.search, mode: 'insensitive' as const } },
          ],
        }
      : {};

    // Get total count for pagination
    const total = await this.prisma.user.count({ where });

    // Fetch users with file aggregation
    const users = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        status: true,
        _count: {
          select: { files: true },
        },
        files: {
          select: { fileSize: true },
        },
      },
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: pageSize,
    });

    // Map to UserListItem, computing totalStorage from file sizes
    const data: UserListItem[] = users.map((user) => ({
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      fileCount: user._count.files,
      totalStorage: user.files.reduce((sum, file) => sum + file.fileSize, BigInt(0)),
      status: user.status,
    }));

    return {
      data,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /**
   * Get detailed information about a single user including file count, storage, and status.
   * Throws NotFoundError if user does not exist.
   */
  async getUserById(id: string): Promise<UserDetail> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        updatedAt: true,
        status: true,
        _count: {
          select: { files: true },
        },
        files: {
          select: { fileSize: true },
        },
      },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      fileCount: user._count.files,
      totalStorage: user.files.reduce((sum, file) => sum + file.fileSize, BigInt(0)),
      status: user.status,
    };
  }

  /**
   * Update a user's status (active or disabled).
   * When disabling a user, revokes all their active refresh tokens.
   * Creates an audit log entry for the status change.
   */
  async updateUserStatus(
    id: string,
    status: 'active' | 'disabled',
    adminId: string,
    ipAddress: string
  ): Promise<void> {
    // Verify user exists
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, status: true },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Update user status
    await this.prisma.user.update({
      where: { id },
      data: { status },
    });

    // If disabling, revoke all active refresh tokens
    if (status === 'disabled') {
      await this.tokenRepo.revokeAllForUser(id);
    }

    // Create audit log entry
    await this.auditRepo.log({
      userId: adminId,
      action: 'admin.user_status_change',
      resourceType: 'user',
      resourceId: id,
      ipAddress,
    });
  }
}
