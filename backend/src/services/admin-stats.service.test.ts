import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminStatsService } from './admin-stats.service';

function createMockPrisma(overrides: {
  userCount?: number;
  fileCount?: number;
  fileSizeSum?: bigint | null;
  usersLast30Days?: number;
  filesLast30Days?: number;
} = {}) {
  const {
    userCount = 10,
    fileCount = 25,
    fileSizeSum = BigInt(1024000),
    usersLast30Days = 3,
    filesLast30Days = 7,
  } = overrides;

  return {
    user: {
      count: vi.fn().mockImplementation((args?: any) => {
        if (args?.where?.createdAt) {
          return Promise.resolve(usersLast30Days);
        }
        return Promise.resolve(userCount);
      }),
    },
    file: {
      count: vi.fn().mockImplementation((args?: any) => {
        if (args?.where?.createdAt) {
          return Promise.resolve(filesLast30Days);
        }
        return Promise.resolve(fileCount);
      }),
      aggregate: vi.fn().mockResolvedValue({
        _sum: { fileSize: fileSizeSum },
      }),
    },
  } as any;
}

describe('AdminStatsService', () => {
  let service: AdminStatsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = createMockPrisma();
    service = new AdminStatsService(mockPrisma);
  });

  it('should return correct total users count', async () => {
    const stats = await service.getStatistics();
    expect(stats.totalUsers).toBe(10);
  });

  it('should return correct total files count', async () => {
    const stats = await service.getStatistics();
    expect(stats.totalFiles).toBe(25);
  });

  it('should return correct total storage bytes', async () => {
    const stats = await service.getStatistics();
    expect(stats.totalStorageBytes).toBe(BigInt(1024000));
  });

  it('should return correct users registered in last 30 days', async () => {
    const stats = await service.getStatistics();
    expect(stats.usersLast30Days).toBe(3);
  });

  it('should return correct files uploaded in last 30 days', async () => {
    const stats = await service.getStatistics();
    expect(stats.filesLast30Days).toBe(7);
  });

  it('should return 0n for totalStorageBytes when no files exist', async () => {
    mockPrisma = createMockPrisma({ fileCount: 0, fileSizeSum: null });
    service = new AdminStatsService(mockPrisma);

    const stats = await service.getStatistics();
    expect(stats.totalStorageBytes).toBe(BigInt(0));
  });

  it('should query users with createdAt >= 30 days ago', async () => {
    await service.getStatistics();

    const userCountCalls = mockPrisma.user.count.mock.calls;
    const last30DaysCall = userCountCalls.find(
      (call: any[]) => call[0]?.where?.createdAt
    );

    expect(last30DaysCall).toBeDefined();
    const gteDate = last30DaysCall[0].where.createdAt.gte;
    expect(gteDate).toBeInstanceOf(Date);

    // The date should be approximately 30 days ago (within a few seconds)
    const now = new Date();
    const expectedDate = new Date();
    expectedDate.setDate(expectedDate.getDate() - 30);
    const diffMs = Math.abs(gteDate.getTime() - expectedDate.getTime());
    expect(diffMs).toBeLessThan(5000); // within 5 seconds
  });

  it('should query files with createdAt >= 30 days ago', async () => {
    await service.getStatistics();

    const fileCountCalls = mockPrisma.file.count.mock.calls;
    const last30DaysCall = fileCountCalls.find(
      (call: any[]) => call[0]?.where?.createdAt
    );

    expect(last30DaysCall).toBeDefined();
    const gteDate = last30DaysCall[0].where.createdAt.gte;
    expect(gteDate).toBeInstanceOf(Date);

    const expectedDate = new Date();
    expectedDate.setDate(expectedDate.getDate() - 30);
    const diffMs = Math.abs(gteDate.getTime() - expectedDate.getTime());
    expect(diffMs).toBeLessThan(5000);
  });

  it('should aggregate file sizes using _sum on fileSize', async () => {
    await service.getStatistics();

    expect(mockPrisma.file.aggregate).toHaveBeenCalledWith({
      _sum: { fileSize: true },
    });
  });
});
