/**
 * Admin Statistics Service for CryptoLock.
 * Provides aggregated system metrics for the admin dashboard.
 *
 * Queries:
 * - Total registered users
 * - Total uploaded files
 * - Total storage used (sum of file sizes)
 * - Users registered in the last 30 days
 * - Files uploaded in the last 30 days
 */
import { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../config/database';

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface SystemStatistics {
  totalUsers: number;
  totalFiles: number;
  totalStorageBytes: bigint;
  usersLast30Days: number;
  filesLast30Days: number;
}

export interface IAdminStatsService {
  getStatistics(): Promise<SystemStatistics>;
}

// ─── Admin Stats Service Implementation ─────────────────────────────────────

export class AdminStatsService implements IAdminStatsService {
  private prisma: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma ?? getPrismaClient();
  }

  /**
   * Retrieve aggregated system statistics.
   * Computes total users, total files, total storage (sum of file_size),
   * users registered in the last 30 days, and files uploaded in the last 30 days.
   */
  async getStatistics(): Promise<SystemStatistics> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [
      totalUsers,
      totalFiles,
      storageAggregate,
      usersLast30Days,
      filesLast30Days,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.file.count(),
      this.prisma.file.aggregate({
        _sum: { fileSize: true },
      }),
      this.prisma.user.count({
        where: { createdAt: { gte: thirtyDaysAgo } },
      }),
      this.prisma.file.count({
        where: { createdAt: { gte: thirtyDaysAgo } },
      }),
    ]);

    const totalStorageBytes = storageAggregate._sum.fileSize ?? BigInt(0);

    return {
      totalUsers,
      totalFiles,
      totalStorageBytes,
      usersLast30Days,
      filesLast30Days,
    };
  }
}
