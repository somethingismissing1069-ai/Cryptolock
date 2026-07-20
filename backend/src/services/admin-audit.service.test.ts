import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminAuditService, isValidISO8601Date } from './admin-audit.service';
import { ValidationError } from '../utils/errors';

// ─── Mocks ──────────────────────────────────────────────────────────────────

const mockCount = vi.fn();
const mockFindMany = vi.fn();

vi.mock('../config/database', () => ({
  getPrismaClient: () => ({
    auditLog: {
      count: mockCount,
      findMany: mockFindMany,
    },
  }),
}));

// ─── Test Data ──────────────────────────────────────────────────────────────

const sampleLogs = [
  {
    id: 'log-1',
    userId: 'user-1',
    action: 'admin.login',
    resourceType: 'admin',
    resourceId: 'user-1',
    ipAddress: '192.168.1.1',
    timestamp: new Date('2024-01-15T10:00:00Z'),
  },
  {
    id: 'log-2',
    userId: 'user-2',
    action: 'file.upload',
    resourceType: 'file',
    resourceId: 'file-abc',
    ipAddress: '10.0.0.1',
    timestamp: new Date('2024-01-14T09:00:00Z'),
  },
  {
    id: 'log-3',
    userId: null,
    action: 'admin.login_failed',
    resourceType: 'admin',
    resourceId: 'unknown@test.com',
    ipAddress: '172.16.0.1',
    timestamp: new Date('2024-01-13T08:00:00Z'),
  },
];

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('AdminAuditService', () => {
  let service: AdminAuditService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockCount.mockResolvedValue(3);
    mockFindMany.mockResolvedValue(sampleLogs);
    service = new AdminAuditService();
  });

  describe('getAuditLogs', () => {
    it('should return paginated results with default page and pageSize', async () => {
      const result = await service.getAuditLogs({});

      expect(result.data).toEqual(sampleLogs);
      expect(result.total).toBe(3);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(50);
      expect(result.totalPages).toBe(1);
    });

    it('should order results by timestamp descending', async () => {
      await service.getAuditLogs({});

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { timestamp: 'desc' },
        })
      );
    });

    it('should apply pagination correctly', async () => {
      mockCount.mockResolvedValue(120);

      const result = await service.getAuditLogs({ page: 3, pageSize: 25 });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 50, // (3-1) * 25
          take: 25,
        })
      );
      expect(result.page).toBe(3);
      expect(result.pageSize).toBe(25);
      expect(result.totalPages).toBe(5); // ceil(120/25)
    });

    it('should cap pageSize at 200', async () => {
      await service.getAuditLogs({ pageSize: 500 });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 200,
        })
      );
    });

    it('should default pageSize to 50 when not provided', async () => {
      await service.getAuditLogs({});

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 50,
        })
      );
    });

    it('should normalize page to minimum of 1', async () => {
      await service.getAuditLogs({ page: -5 });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
        })
      );
    });

    it('should normalize pageSize to minimum of 1', async () => {
      await service.getAuditLogs({ pageSize: 0 });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 1,
        })
      );
    });

    it('should filter by userId with exact match', async () => {
      await service.getAuditLogs({ userId: 'user-1' });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'user-1',
          }),
        })
      );
    });

    it('should filter by action with case-insensitive substring match', async () => {
      await service.getAuditLogs({ action: 'admin' });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            action: {
              contains: 'admin',
              mode: 'insensitive',
            },
          }),
        })
      );
    });

    it('should filter by startDate (gte)', async () => {
      await service.getAuditLogs({ startDate: '2024-01-14T00:00:00Z' });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            timestamp: expect.objectContaining({
              gte: new Date('2024-01-14T00:00:00Z'),
            }),
          }),
        })
      );
    });

    it('should filter by endDate (lte)', async () => {
      await service.getAuditLogs({ endDate: '2024-01-15T23:59:59Z' });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            timestamp: expect.objectContaining({
              lte: new Date('2024-01-15T23:59:59Z'),
            }),
          }),
        })
      );
    });

    it('should filter by both startDate and endDate (range)', async () => {
      await service.getAuditLogs({
        startDate: '2024-01-13T00:00:00Z',
        endDate: '2024-01-15T23:59:59Z',
      });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            timestamp: {
              gte: new Date('2024-01-13T00:00:00Z'),
              lte: new Date('2024-01-15T23:59:59Z'),
            },
          }),
        })
      );
    });

    it('should apply all filters as AND logic', async () => {
      await service.getAuditLogs({
        userId: 'user-1',
        action: 'login',
        startDate: '2024-01-01T00:00:00Z',
        endDate: '2024-01-31T23:59:59Z',
      });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: 'user-1',
            action: {
              contains: 'login',
              mode: 'insensitive',
            },
            timestamp: {
              gte: new Date('2024-01-01T00:00:00Z'),
              lte: new Date('2024-01-31T23:59:59Z'),
            },
          },
        })
      );
    });

    it('should throw ValidationError for invalid startDate', async () => {
      await expect(
        service.getAuditLogs({ startDate: 'not-a-date' })
      ).rejects.toThrow(ValidationError);

      await expect(
        service.getAuditLogs({ startDate: 'not-a-date' })
      ).rejects.toThrow('Invalid startDate format. Expected ISO 8601 date.');
    });

    it('should throw ValidationError for invalid endDate', async () => {
      await expect(
        service.getAuditLogs({ endDate: '2024-13-45' })
      ).rejects.toThrow(ValidationError);

      await expect(
        service.getAuditLogs({ endDate: '2024-13-45' })
      ).rejects.toThrow('Invalid endDate format. Expected ISO 8601 date.');
    });

    it('should throw ValidationError for non-ISO date strings', async () => {
      await expect(
        service.getAuditLogs({ startDate: '01/15/2024' })
      ).rejects.toThrow(ValidationError);

      await expect(
        service.getAuditLogs({ endDate: 'January 15, 2024' })
      ).rejects.toThrow(ValidationError);
    });

    it('should accept valid ISO 8601 date formats', async () => {
      // Date only
      await expect(
        service.getAuditLogs({ startDate: '2024-01-15' })
      ).resolves.not.toThrow();

      // Date with time
      await expect(
        service.getAuditLogs({ startDate: '2024-01-15T10:30:00Z' })
      ).resolves.not.toThrow();

      // Date with timezone offset
      await expect(
        service.getAuditLogs({ endDate: '2024-01-15T10:30:00+05:30' })
      ).resolves.not.toThrow();
    });

    it('should select only required fields', async () => {
      await service.getAuditLogs({});

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          select: {
            id: true,
            userId: true,
            action: true,
            resourceType: true,
            resourceId: true,
            ipAddress: true,
            timestamp: true,
          },
        })
      );
    });

    it('should return correct totalPages calculation', async () => {
      mockCount.mockResolvedValue(101);

      const result = await service.getAuditLogs({ pageSize: 50 });

      expect(result.totalPages).toBe(3); // ceil(101/50)
    });

    it('should return 0 totalPages when no results', async () => {
      mockCount.mockResolvedValue(0);
      mockFindMany.mockResolvedValue([]);

      const result = await service.getAuditLogs({});

      expect(result.total).toBe(0);
      expect(result.totalPages).toBe(0);
      expect(result.data).toEqual([]);
    });

    it('should not apply userId filter when not provided', async () => {
      await service.getAuditLogs({ action: 'login' });

      const callArgs = mockFindMany.mock.calls[0][0];
      expect(callArgs.where).not.toHaveProperty('userId');
    });

    it('should not apply action filter when not provided', async () => {
      await service.getAuditLogs({ userId: 'user-1' });

      const callArgs = mockFindMany.mock.calls[0][0];
      expect(callArgs.where).not.toHaveProperty('action');
    });

    it('should not apply timestamp filter when dates not provided', async () => {
      await service.getAuditLogs({ userId: 'user-1' });

      const callArgs = mockFindMany.mock.calls[0][0];
      expect(callArgs.where).not.toHaveProperty('timestamp');
    });
  });

  describe('isValidISO8601Date', () => {
    it('should return true for valid ISO 8601 date strings', () => {
      expect(isValidISO8601Date('2024-01-15')).toBe(true);
      expect(isValidISO8601Date('2024-01-15T10:30:00Z')).toBe(true);
      expect(isValidISO8601Date('2024-01-15T10:30:00+05:30')).toBe(true);
      expect(isValidISO8601Date('2024-01-15T10:30:00.000Z')).toBe(true);
      expect(isValidISO8601Date('2024-12-31T23:59:59Z')).toBe(true);
    });

    it('should return false for invalid date strings', () => {
      expect(isValidISO8601Date('not-a-date')).toBe(false);
      expect(isValidISO8601Date('01/15/2024')).toBe(false);
      expect(isValidISO8601Date('January 15, 2024')).toBe(false);
      expect(isValidISO8601Date('2024-13-45')).toBe(false);
      expect(isValidISO8601Date('')).toBe(false);
      expect(isValidISO8601Date('12345')).toBe(false);
    });
  });
});
