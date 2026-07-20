/**
 * Admin Audit Service for CryptoLock.
 * Provides paginated audit log retrieval with filtering for the Super Admin panel.
 *
 * Filters are applied as AND logic (intersection):
 * - userId: exact match
 * - action: case-insensitive substring match
 * - startDate/endDate: timestamp range (inclusive)
 *
 * Results are always ordered by timestamp descending.
 * Default pageSize: 50, max: 200.
 */
import { getPrismaClient } from '../config/database';
import { ValidationError } from '../utils/errors';

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface AuditLogQuery {
  userId?: string;
  action?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditLogItem {
  id: string;
  userId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  ipAddress: string;
  timestamp: Date;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

// ─── Utility Functions ──────────────────────────────────────────────────────

/**
 * Validates that a string is a valid ISO 8601 date.
 * Returns true if valid, false otherwise.
 */
export function isValidISO8601Date(dateStr: string): boolean {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) {
    return false;
  }
  // Ensure it's not just a number being coerced to a date
  // ISO 8601 patterns: YYYY-MM-DD, YYYY-MM-DDTHH:mm:ss, YYYY-MM-DDTHH:mm:ssZ, etc.
  const iso8601Regex = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
  return iso8601Regex.test(dateStr);
}

// ─── Admin Audit Service Implementation ─────────────────────────────────────

export class AdminAuditService {
  /**
   * Retrieve paginated audit logs with optional filters.
   * Filters are applied as AND logic. Results ordered by timestamp descending.
   *
   * @throws ValidationError if startDate or endDate are invalid ISO 8601 dates
   */
  async getAuditLogs(query: AuditLogQuery): Promise<PaginatedResult<AuditLogItem>> {
    const prisma = getPrismaClient();

    // Validate and normalize pagination
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE));

    // Validate date formats if provided
    if (query.startDate !== undefined && query.startDate !== '') {
      if (!isValidISO8601Date(query.startDate)) {
        throw new ValidationError('Invalid startDate format. Expected ISO 8601 date.');
      }
    }

    if (query.endDate !== undefined && query.endDate !== '') {
      if (!isValidISO8601Date(query.endDate)) {
        throw new ValidationError('Invalid endDate format. Expected ISO 8601 date.');
      }
    }

    // Build where clause with AND logic
    const where: Record<string, unknown> = {};

    if (query.userId) {
      where.userId = query.userId;
    }

    if (query.action) {
      where.action = {
        contains: query.action,
        mode: 'insensitive',
      };
    }

    if (query.startDate && isValidISO8601Date(query.startDate)) {
      where.timestamp = {
        ...(where.timestamp as object || {}),
        gte: new Date(query.startDate),
      };
    }

    if (query.endDate && isValidISO8601Date(query.endDate)) {
      where.timestamp = {
        ...(where.timestamp as object || {}),
        lte: new Date(query.endDate),
      };
    }

    // Execute count and data queries
    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          userId: true,
          action: true,
          resourceType: true,
          resourceId: true,
          ipAddress: true,
          timestamp: true,
        },
      }),
    ]);

    const totalPages = Math.ceil(total / pageSize);

    return {
      data: logs,
      total,
      page,
      pageSize,
      totalPages,
    };
  }
}
