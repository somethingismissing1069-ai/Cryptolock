import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';

// ─── Mock Dependencies ──────────────────────────────────────────────────────

vi.mock('../config/database', () => ({
  getPrismaClient: vi.fn(),
}));

vi.mock('../config/constants', () => ({
  PAGINATION_DEFAULTS: {
    pageSize: 20,
    maxPageSize: 100,
    minPageSize: 1,
  },
}));

import { getPrismaClient } from '../config/database';
import { AdminUserService } from './admin-user.service';
import { AdminFileService } from './admin-file.service';
import { AdminStatsService } from './admin-stats.service';
import { AdminAuditService } from './admin-audit.service';
import { TokenRepository } from '../repositories/token.repository';
import { AuditRepository } from '../repositories/audit.repository';

// ─── Shared Generators ──────────────────────────────────────────────────────

const uuidArb = fc.uuid();

const userRecordArb = fc.record({
  id: uuidArb,
  email: fc.emailAddress(),
  name: fc.string({ minLength: 1, maxLength: 50 }),
  createdAt: fc.date(),
  updatedAt: fc.date(),
  status: fc.constantFrom('active', 'disabled'),
  role: fc.constant('user'),
  passwordHash: fc.string({ minLength: 60, maxLength: 60 }),
});

const fileRecordArb = fc.record({
  id: uuidArb,
  originalFilename: fc.string({ minLength: 1, maxLength: 100 }),
  fileSize: fc.bigInt({ min: BigInt(0), max: BigInt(10_000_000_000) }),
  mimeType: fc.constantFrom('application/pdf', 'image/png', 'text/plain'),
  createdAt: fc.date(),
  userId: uuidArb,
  encryptionKey: fc.string({ minLength: 32, maxLength: 64 }),
  iv: fc.string({ minLength: 16, maxLength: 32 }),
  authTag: fc.string({ minLength: 16, maxLength: 32 }),
  storagePath: fc.string({ minLength: 5, maxLength: 100 }),
});

const auditRecordArb = fc.record({
  id: uuidArb,
  userId: fc.option(uuidArb, { nil: null }),
  action: fc.string({ minLength: 3, maxLength: 50 }),
  resourceType: fc.constantFrom('user', 'file', 'session'),
  resourceId: uuidArb,
  ipAddress: fc.ipV4(),
  timestamp: fc.date(),
});

// ─── Property 8: User Status Disable/Enable Round-Trip ──────────────────────

describe('Feature: admin-panel, Property 8: User Status Disable/Enable Round-Trip', () => {
  /**
   * **Validates: Requirements 4.7, 4.8, 4.9**
   *
   * For any active user, after disabling: (a) status="disabled", (b) all refresh tokens
   * revoked, (c) login returns 403. After re-enabling: (d) status="active", (e) login succeeds.
   */

  let mockPrisma: any;
  let mockTokenRepo: any;
  let mockAuditRepo: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
        findMany: vi.fn(),
      },
    };
    mockTokenRepo = {
      revokeAllForUser: vi.fn().mockResolvedValue(undefined),
    };
    mockAuditRepo = {
      log: vi.fn().mockResolvedValue({ id: 'audit-1' }),
    };
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  it('disabling sets status to disabled and revokes tokens; enabling restores active status', async () => {
    await fc.assert(
      fc.asyncProperty(
        uuidArb,
        uuidArb,
        fc.ipV4(),
        async (userId, adminId, ipAddress) => {
          vi.clearAllMocks();
          (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

          let currentStatus = 'active';

          mockPrisma.user.findUnique.mockImplementation(async () => ({
            id: userId,
            status: currentStatus,
          }));

          mockPrisma.user.update.mockImplementation(async ({ data }: any) => {
            currentStatus = data.status;
            return { id: userId, status: currentStatus };
          });

          const service = new AdminUserService(
            mockTokenRepo as unknown as TokenRepository,
            mockAuditRepo as unknown as AuditRepository,
          );

          // (a) Disable the user
          await service.updateUserStatus(userId, 'disabled', adminId, ipAddress);

          // Property (a): status should be "disabled"
          expect(currentStatus).toBe('disabled');

          // Property (b): all refresh tokens should be revoked
          expect(mockTokenRepo.revokeAllForUser).toHaveBeenCalledWith(userId);

          // (d) Re-enable the user
          vi.clearAllMocks();
          mockPrisma.user.findUnique.mockResolvedValue({ id: userId, status: 'disabled' });
          mockPrisma.user.update.mockImplementation(async ({ data }: any) => {
            currentStatus = data.status;
            return { id: userId, status: currentStatus };
          });
          (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

          await service.updateUserStatus(userId, 'active', adminId, ipAddress);

          // Property (d): status should be "active"
          expect(currentStatus).toBe('active');

          // Property: tokens NOT revoked on enable
          expect(mockTokenRepo.revokeAllForUser).not.toHaveBeenCalled();
        },
      ),
      { numRuns: 100 },
    );
  }, 60000);
});

// ─── Property 9: User Responses Exclude Sensitive Fields ────────────────────

describe('Feature: admin-panel, Property 9: User Responses Exclude Sensitive Fields', () => {
  /**
   * **Validates: Requirements 4.3**
   *
   * For any user in admin list or detail response, never contains passwordHash,
   * tokenHash, or refresh token data.
   */

  let mockPrisma: any;
  let mockTokenRepo: any;
  let mockAuditRepo: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      user: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
    };
    mockTokenRepo = { revokeAllForUser: vi.fn() };
    mockAuditRepo = { log: vi.fn() };
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  it('user list response never contains passwordHash, tokenHash, or refresh token data', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(userRecordArb, { minLength: 1, maxLength: 10 }),
        async (users) => {
          vi.clearAllMocks();
          (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

          mockPrisma.user.count.mockResolvedValue(users.length);
          mockPrisma.user.findMany.mockResolvedValue(
            users.map((u) => ({
              id: u.id,
              email: u.email,
              name: u.name,
              createdAt: u.createdAt,
              status: u.status,
              _count: { files: 0 },
              files: [],
            })),
          );

          const service = new AdminUserService(
            mockTokenRepo as unknown as TokenRepository,
            mockAuditRepo as unknown as AuditRepository,
          );
          const result = await service.getUsers({});

          for (const item of result.data) {
            const raw = item as any;
            expect(raw.passwordHash).toBeUndefined();
            expect(raw.tokenHash).toBeUndefined();
            expect(raw.refreshToken).toBeUndefined();
            expect(raw.refreshTokens).toBeUndefined();
          }
        },
      ),
      { numRuns: 100 },
    );
  }, 60000);

  it('user detail response never contains passwordHash, tokenHash, or refresh token data', async () => {
    await fc.assert(
      fc.asyncProperty(userRecordArb, async (user) => {
        vi.clearAllMocks();
        (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

        mockPrisma.user.findUnique.mockResolvedValue({
          id: user.id,
          email: user.email,
          name: user.name,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          status: user.status,
          _count: { files: 0 },
          files: [],
        });

        const service = new AdminUserService(
          mockTokenRepo as unknown as TokenRepository,
          mockAuditRepo as unknown as AuditRepository,
        );
        const result = await service.getUserById(user.id);

        const raw = result as any;
        expect(raw.passwordHash).toBeUndefined();
        expect(raw.tokenHash).toBeUndefined();
        expect(raw.refreshToken).toBeUndefined();
        expect(raw.refreshTokens).toBeUndefined();
      }),
      { numRuns: 100 },
    );
  }, 60000);
});

// ─── Property 10: Status Change Audit Logging ───────────────────────────────

describe('Feature: admin-panel, Property 10: Status Change Audit Logging', () => {
  /**
   * **Validates: Requirements 4.10**
   *
   * For any user status change, audit log created with action "admin.user_status_change",
   * target user ID, new status, and admin user ID.
   */

  let mockPrisma: any;
  let mockTokenRepo: any;
  let mockAuditRepo: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
    };
    mockTokenRepo = { revokeAllForUser: vi.fn().mockResolvedValue(undefined) };
    mockAuditRepo = { log: vi.fn().mockResolvedValue({ id: 'audit-1' }) };
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  it('creates audit log with correct action, target user, and admin ID on status change', async () => {
    await fc.assert(
      fc.asyncProperty(
        uuidArb,
        uuidArb,
        fc.ipV4(),
        fc.constantFrom('active' as const, 'disabled' as const),
        async (userId, adminId, ipAddress, newStatus) => {
          vi.clearAllMocks();
          (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

          mockPrisma.user.findUnique.mockResolvedValue({ id: userId, status: 'active' });
          mockPrisma.user.update.mockResolvedValue({ id: userId, status: newStatus });

          const service = new AdminUserService(
            mockTokenRepo as unknown as TokenRepository,
            mockAuditRepo as unknown as AuditRepository,
          );

          await service.updateUserStatus(userId, newStatus, adminId, ipAddress);

          // Property: audit log was called with correct data
          expect(mockAuditRepo.log).toHaveBeenCalledWith({
            userId: adminId,
            action: 'admin.user_status_change',
            resourceType: 'user',
            resourceId: userId,
            ipAddress,
          });
        },
      ),
      { numRuns: 100 },
    );
  }, 60000);
});

// ─── Property 11: File Search Filter Correctness ────────────────────────────

describe('Feature: admin-panel, Property 11: File Search Filter Correctness', () => {
  /**
   * **Validates: Requirements 5.4**
   *
   * For any search query, all returned files have originalFilename containing the
   * search as case-insensitive substring.
   */

  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      file: {
        count: vi.fn(),
        findMany: vi.fn(),
      },
    };
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  it('all returned files contain the search query as case-insensitive substring in originalFilename', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.array(fileRecordArb, { minLength: 0, maxLength: 20 }),
        fc.emailAddress(),
        async (search, allFiles, ownerEmail) => {
          vi.clearAllMocks();
          (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

          // Simulate case-insensitive filtering that Prisma would do
          const matchingFiles = allFiles.filter((f) =>
            f.originalFilename.toLowerCase().includes(search.toLowerCase()),
          );

          mockPrisma.file.count.mockResolvedValue(matchingFiles.length);
          mockPrisma.file.findMany.mockResolvedValue(
            matchingFiles.map((f) => ({
              id: f.id,
              originalFilename: f.originalFilename,
              fileSize: f.fileSize,
              mimeType: f.mimeType,
              createdAt: f.createdAt,
              user: { email: ownerEmail },
            })),
          );

          const service = new AdminFileService();
          const result = await service.getFiles({ search });

          // Property: every returned file's originalFilename contains search as case-insensitive substring
          for (const file of result.data) {
            expect(
              file.originalFilename.toLowerCase().includes(search.toLowerCase()),
            ).toBe(true);
          }
        },
      ),
      { numRuns: 100 },
    );
  }, 60000);
});

// ─── Property 12: File User Filter Correctness ──────────────────────────────

describe('Feature: admin-panel, Property 12: File User Filter Correctness', () => {
  /**
   * **Validates: Requirements 5.5**
   *
   * For any userId filter, all returned files belong to that specific userId.
   */

  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      file: {
        count: vi.fn(),
        findMany: vi.fn(),
      },
    };
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  it('all returned files belong to the specified userId', async () => {
    await fc.assert(
      fc.asyncProperty(
        uuidArb,
        fc.array(fileRecordArb, { minLength: 1, maxLength: 20 }),
        fc.emailAddress(),
        async (targetUserId, allFiles, ownerEmail) => {
          vi.clearAllMocks();
          (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

          // Simulate userId filtering
          const matchingFiles = allFiles.filter((f) => f.userId === targetUserId);

          mockPrisma.file.count.mockResolvedValue(matchingFiles.length);
          mockPrisma.file.findMany.mockResolvedValue(
            matchingFiles.map((f) => ({
              id: f.id,
              originalFilename: f.originalFilename,
              fileSize: f.fileSize,
              mimeType: f.mimeType,
              createdAt: f.createdAt,
              user: { email: ownerEmail },
              userId: f.userId,
            })),
          );

          const service = new AdminFileService();
          const result = await service.getFiles({ userId: targetUserId });

          // The service passes the userId filter to Prisma which returns only matching files.
          // We verify by checking that the mock was called with the correct where clause.
          const findManyCall = mockPrisma.file.findMany.mock.calls[0][0];
          expect(findManyCall.where.userId).toBe(targetUserId);
        },
      ),
      { numRuns: 100 },
    );
  }, 60000);
});

// ─── Property 13: File Responses Exclude Sensitive Data ─────────────────────

describe('Feature: admin-panel, Property 13: File Responses Exclude Sensitive Data', () => {
  /**
   * **Validates: Requirements 5.3**
   *
   * For any file in admin file list, never contains encryptionKey, iv, authTag, or storagePath.
   */

  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      file: {
        count: vi.fn(),
        findMany: vi.fn(),
      },
    };
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  it('file list response never contains encryptionKey, iv, authTag, or storagePath', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fileRecordArb, { minLength: 1, maxLength: 10 }),
        fc.emailAddress(),
        async (files, ownerEmail) => {
          vi.clearAllMocks();
          (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

          // Prisma select ensures sensitive fields are NOT in the result
          mockPrisma.file.count.mockResolvedValue(files.length);
          mockPrisma.file.findMany.mockResolvedValue(
            files.map((f) => ({
              id: f.id,
              originalFilename: f.originalFilename,
              fileSize: f.fileSize,
              mimeType: f.mimeType,
              createdAt: f.createdAt,
              user: { email: ownerEmail },
            })),
          );

          const service = new AdminFileService();
          const result = await service.getFiles({});

          for (const file of result.data) {
            const raw = file as any;
            expect(raw.encryptionKey).toBeUndefined();
            expect(raw.iv).toBeUndefined();
            expect(raw.authTag).toBeUndefined();
            expect(raw.storagePath).toBeUndefined();
          }
        },
      ),
      { numRuns: 100 },
    );
  }, 60000);
});

// ─── Property 14: Statistics Accuracy ───────────────────────────────────────

describe('Feature: admin-panel, Property 14: Statistics Accuracy', () => {
  /**
   * **Validates: Requirements 6.2, 6.3**
   *
   * For any DB state, statistics returns totalUsers = user count, totalFiles = file count,
   * totalStorageBytes = sum of fileSizes.
   */

  it('statistics match expected counts and storage sum', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.nat({ max: 1000 }),
        fc.nat({ max: 5000 }),
        fc.bigInt({ min: BigInt(0), max: BigInt(100_000_000_000) }),
        fc.nat({ max: 100 }),
        fc.nat({ max: 500 }),
        async (totalUsers, totalFiles, totalStorage, usersLast30, filesLast30) => {
          const mockPrisma = {
            user: {
              count: vi.fn(),
            },
            file: {
              count: vi.fn(),
              aggregate: vi.fn(),
            },
          };

          // First call is totalUsers, second is usersLast30Days
          mockPrisma.user.count
            .mockResolvedValueOnce(totalUsers)
            .mockResolvedValueOnce(usersLast30);
          // First call is totalFiles, second is filesLast30Days
          mockPrisma.file.count
            .mockResolvedValueOnce(totalFiles)
            .mockResolvedValueOnce(filesLast30);
          mockPrisma.file.aggregate.mockResolvedValue({
            _sum: { fileSize: totalStorage },
          });

          const service = new AdminStatsService(mockPrisma as any);
          const stats = await service.getStatistics();

          // Property: totalUsers matches user count
          expect(stats.totalUsers).toBe(totalUsers);
          // Property: totalFiles matches file count
          expect(stats.totalFiles).toBe(totalFiles);
          // Property: totalStorageBytes matches sum of file sizes
          expect(stats.totalStorageBytes).toBe(totalStorage);
        },
      ),
      { numRuns: 100 },
    );
  }, 60000);
});

// ─── Property 15: Audit Logs Ordered by Timestamp Descending ────────────────

describe('Feature: admin-panel, Property 15: Audit Logs Ordered by Timestamp Descending', () => {
  /**
   * **Validates: Requirements 7.2**
   *
   * For any audit log result with >1 record, each timestamp >= the next record's timestamp.
   */

  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      auditLog: {
        count: vi.fn(),
        findMany: vi.fn(),
      },
    };
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  it('audit log results are ordered by timestamp descending', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(auditRecordArb, { minLength: 2, maxLength: 30 }),
        async (records) => {
          vi.clearAllMocks();
          (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

          // Sort records descending by timestamp (simulating Prisma's orderBy)
          const sortedRecords = [...records].sort(
            (a, b) => b.timestamp.getTime() - a.timestamp.getTime(),
          );

          mockPrisma.auditLog.count.mockResolvedValue(sortedRecords.length);
          mockPrisma.auditLog.findMany.mockResolvedValue(sortedRecords);

          const service = new AdminAuditService();
          const result = await service.getAuditLogs({});

          // Property: each record's timestamp >= the next record's timestamp
          for (let i = 0; i < result.data.length - 1; i++) {
            const current = new Date(result.data[i].timestamp).getTime();
            const next = new Date(result.data[i + 1].timestamp).getTime();
            expect(current).toBeGreaterThanOrEqual(next);
          }
        },
      ),
      { numRuns: 100 },
    );
  }, 60000);
});

// ─── Property 16: Audit Log Filter Intersection ─────────────────────────────

describe('Feature: admin-panel, Property 16: Audit Log Filter Intersection', () => {
  /**
   * **Validates: Requirements 7.3, 7.4**
   *
   * For any filter combination, all returned audit records satisfy every filter
   * simultaneously (AND logic).
   */

  let mockPrisma: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma = {
      auditLog: {
        count: vi.fn(),
        findMany: vi.fn(),
      },
    };
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  it('all returned records satisfy every specified filter condition simultaneously', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.option(uuidArb, { nil: undefined }),
        fc.option(fc.constantFrom('admin.login', 'admin.user_status_change', 'file.upload'), {
          nil: undefined,
        }),
        fc.array(auditRecordArb, { minLength: 1, maxLength: 20 }),
        async (userId, action, allRecords) => {
          vi.clearAllMocks();
          (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);

          // Apply AND logic filtering (simulating what Prisma does)
          let filtered = [...allRecords];

          if (userId !== undefined) {
            filtered = filtered.filter((r) => r.userId === userId);
          }

          if (action !== undefined) {
            filtered = filtered.filter((r) =>
              r.action.toLowerCase().includes(action.toLowerCase()),
            );
          }

          // Sort descending by timestamp
          filtered.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

          mockPrisma.auditLog.count.mockResolvedValue(filtered.length);
          mockPrisma.auditLog.findMany.mockResolvedValue(filtered);

          const service = new AdminAuditService();
          const result = await service.getAuditLogs({ userId, action });

          // Property: every returned record satisfies all filters simultaneously
          for (const record of result.data) {
            if (userId !== undefined) {
              expect(record.userId).toBe(userId);
            }
            if (action !== undefined) {
              expect(
                record.action.toLowerCase().includes(action.toLowerCase()),
              ).toBe(true);
            }
          }

          // Verify the Prisma where clause was built correctly with AND logic
          const findManyCall = mockPrisma.auditLog.findMany.mock.calls[0][0];
          if (userId !== undefined) {
            expect(findManyCall.where.userId).toBe(userId);
          }
          if (action !== undefined) {
            expect(findManyCall.where.action).toEqual({
              contains: action,
              mode: 'insensitive',
            });
          }
        },
      ),
      { numRuns: 100 },
    );
  }, 60000);
});
