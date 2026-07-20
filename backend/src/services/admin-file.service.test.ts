import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminFileService } from './admin-file.service';

// Mock the database module
vi.mock('../config/database', () => ({
  getPrismaClient: vi.fn(),
}));

import { getPrismaClient } from '../config/database';

describe('AdminFileService', () => {
  let service: AdminFileService;
  let mockPrisma: {
    file: {
      count: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    mockPrisma = {
      file: {
        count: vi.fn(),
        findMany: vi.fn(),
      },
    };
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
    service = new AdminFileService();
  });

  describe('getFiles', () => {
    it('should return paginated file list with defaults', async () => {
      const mockFiles = [
        {
          id: 'file-1',
          originalFilename: 'document.pdf',
          fileSize: BigInt(1024),
          mimeType: 'application/pdf',
          createdAt: new Date('2024-01-15'),
          user: { email: 'user@example.com' },
        },
      ];

      mockPrisma.file.count.mockResolvedValue(1);
      mockPrisma.file.findMany.mockResolvedValue(mockFiles);

      const result = await service.getFiles({});

      expect(result.data).toHaveLength(1);
      expect(result.data[0]).toEqual({
        id: 'file-1',
        originalFilename: 'document.pdf',
        fileSize: BigInt(1024),
        mimeType: 'application/pdf',
        createdAt: new Date('2024-01-15'),
        ownerEmail: 'user@example.com',
      });
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
      expect(result.total).toBe(1);
      expect(result.totalPages).toBe(1);
    });

    it('should apply case-insensitive search on originalFilename', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ search: 'Report' });

      expect(mockPrisma.file.count).toHaveBeenCalledWith({
        where: {
          originalFilename: {
            contains: 'Report',
            mode: 'insensitive',
          },
        },
      });
    });

    it('should filter by userId', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ userId: 'user-123' });

      expect(mockPrisma.file.count).toHaveBeenCalledWith({
        where: { userId: 'user-123' },
      });
    });

    it('should combine search and userId filters', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ search: 'test', userId: 'user-456' });

      expect(mockPrisma.file.count).toHaveBeenCalledWith({
        where: {
          originalFilename: {
            contains: 'test',
            mode: 'insensitive',
          },
          userId: 'user-456',
        },
      });
    });

    it('should sort by name ascending', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ sortBy: 'name', sortOrder: 'asc' });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { originalFilename: 'asc' },
        }),
      );
    });

    it('should sort by size descending', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ sortBy: 'size', sortOrder: 'desc' });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { fileSize: 'desc' },
        }),
      );
    });

    it('should sort by owner email', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ sortBy: 'owner', sortOrder: 'asc' });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { user: { email: 'asc' } },
        }),
      );
    });

    it('should default to sorting by date descending', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({});

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { createdAt: 'desc' },
        }),
      );
    });

    it('should clamp pageSize to max 100', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ pageSize: 500 });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 100,
        }),
      );
    });

    it('should clamp pageSize to min 1', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ pageSize: 0 });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 1,
        }),
      );
    });

    it('should ensure page is at least 1', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ page: -1 });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
        }),
      );
    });

    it('should only select safe fields (no encryptionKey, iv, authTag, storagePath)', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({});

      const selectArg = mockPrisma.file.findMany.mock.calls[0][0].select;
      expect(selectArg).toEqual({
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
      });

      // Ensure sensitive fields are NOT in select
      expect(selectArg).not.toHaveProperty('encryptionKey');
      expect(selectArg).not.toHaveProperty('iv');
      expect(selectArg).not.toHaveProperty('authTag');
      expect(selectArg).not.toHaveProperty('storagePath');
    });

    it('should calculate totalPages correctly', async () => {
      mockPrisma.file.count.mockResolvedValue(45);
      mockPrisma.file.findMany.mockResolvedValue([]);

      const result = await service.getFiles({ pageSize: 10 });

      expect(result.totalPages).toBe(5);
    });

    it('should calculate correct skip for pagination', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await service.getFiles({ page: 3, pageSize: 10 });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 10,
        }),
      );
    });
  });
});
