import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FileRepository } from './file.repository';

// Mock the database module
vi.mock('../config/database', () => {
  const mockPrismaClient = {
    file: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      aggregate: vi.fn(),
    },
  };
  return {
    getPrismaClient: () => mockPrismaClient,
  };
});

import { getPrismaClient } from '../config/database';

const mockPrisma = getPrismaClient() as any;

describe('FileRepository', () => {
  let repository: FileRepository;

  beforeEach(() => {
    repository = new FileRepository();
    vi.clearAllMocks();
  });

  describe('create', () => {
    it('should create a file record with the provided input', async () => {
      const input = {
        userId: 'user-123',
        originalFilename: 'test.pdf',
        sanitizedFilename: 'test.pdf',
        mimeType: 'application/pdf',
        fileSize: BigInt(1024),
        storagePath: '/uploads/uuid-filename',
      };

      const mockFile = { id: 'file-1', ...input, createdAt: new Date(), updatedAt: new Date() };
      mockPrisma.file.create.mockResolvedValue(mockFile);

      const result = await repository.create(input);

      expect(mockPrisma.file.create).toHaveBeenCalledWith({
        data: {
          userId: input.userId,
          originalFilename: input.originalFilename,
          sanitizedFilename: input.sanitizedFilename,
          mimeType: input.mimeType,
          fileSize: input.fileSize,
          storagePath: input.storagePath,
        },
      });
      expect(result).toEqual(mockFile);
    });
  });

  describe('findById', () => {
    it('should return a file when found', async () => {
      const mockFile = { id: 'file-1', userId: 'user-1', sanitizedFilename: 'test.pdf' };
      mockPrisma.file.findUnique.mockResolvedValue(mockFile);

      const result = await repository.findById('file-1');

      expect(mockPrisma.file.findUnique).toHaveBeenCalledWith({ where: { id: 'file-1' } });
      expect(result).toEqual(mockFile);
    });

    it('should return null when file not found', async () => {
      mockPrisma.file.findUnique.mockResolvedValue(null);

      const result = await repository.findById('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('findByIdAndUser', () => {
    it('should return a file when owned by the specified user', async () => {
      const mockFile = { id: 'file-1', userId: 'user-1' };
      mockPrisma.file.findFirst.mockResolvedValue(mockFile);

      const result = await repository.findByIdAndUser('file-1', 'user-1');

      expect(mockPrisma.file.findFirst).toHaveBeenCalledWith({
        where: { id: 'file-1', userId: 'user-1' },
      });
      expect(result).toEqual(mockFile);
    });

    it('should return null when file is not owned by user', async () => {
      mockPrisma.file.findFirst.mockResolvedValue(null);

      const result = await repository.findByIdAndUser('file-1', 'other-user');

      expect(result).toBeNull();
    });
  });

  describe('findByUserWithFilters', () => {
    it('should use default pagination when no options provided', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      const result = await repository.findByUserWithFilters('user-1');

      expect(mockPrisma.file.count).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
      });
      expect(mockPrisma.file.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 20,
      });
      expect(result).toEqual({
        files: [],
        total: 0,
        page: 1,
        pageSize: 20,
        totalPages: 0,
      });
    });

    it('should apply case-insensitive search filter on filename', async () => {
      mockPrisma.file.count.mockResolvedValue(2);
      mockPrisma.file.findMany.mockResolvedValue([
        { id: '1', sanitizedFilename: 'Report.pdf' },
        { id: '2', sanitizedFilename: 'report_2023.pdf' },
      ]);

      await repository.findByUserWithFilters('user-1', { search: 'report' });

      expect(mockPrisma.file.count).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          sanitizedFilename: { contains: 'report', mode: 'insensitive' },
        },
      });
    });

    it('should sort by name ascending', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await repository.findByUserWithFilters('user-1', { sortBy: 'name', sortOrder: 'asc' });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { sanitizedFilename: 'asc' },
        }),
      );
    });

    it('should sort by size descending', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      await repository.findByUserWithFilters('user-1', { sortBy: 'size', sortOrder: 'desc' });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { fileSize: 'desc' },
        }),
      );
    });

    it('should clamp page size to maximum of 100', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      const result = await repository.findByUserWithFilters('user-1', { pageSize: 200 });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 100 }),
      );
      expect(result.pageSize).toBe(100);
    });

    it('should clamp page size to minimum of 1', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      const result = await repository.findByUserWithFilters('user-1', { pageSize: 0 });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 1 }),
      );
      expect(result.pageSize).toBe(1);
    });

    it('should calculate correct pagination for page 2', async () => {
      mockPrisma.file.count.mockResolvedValue(50);
      mockPrisma.file.findMany.mockResolvedValue([]);

      const result = await repository.findByUserWithFilters('user-1', { page: 2, pageSize: 10 });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 10, take: 10 }),
      );
      expect(result.totalPages).toBe(5);
    });

    it('should ensure page is at least 1', async () => {
      mockPrisma.file.count.mockResolvedValue(0);
      mockPrisma.file.findMany.mockResolvedValue([]);

      const result = await repository.findByUserWithFilters('user-1', { page: 0 });

      expect(mockPrisma.file.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0 }),
      );
      expect(result.page).toBe(1);
    });
  });

  describe('updateFilename', () => {
    it('should update both originalFilename and sanitizedFilename', async () => {
      const mockFile = { id: 'file-1', originalFilename: 'new_name.pdf', sanitizedFilename: 'new_name.pdf' };
      mockPrisma.file.update.mockResolvedValue(mockFile);

      const result = await repository.updateFilename('file-1', 'new_name.pdf');

      expect(mockPrisma.file.update).toHaveBeenCalledWith({
        where: { id: 'file-1' },
        data: {
          originalFilename: 'new_name.pdf',
          sanitizedFilename: 'new_name.pdf',
        },
      });
      expect(result).toEqual(mockFile);
    });
  });

  describe('delete', () => {
    it('should delete the file record', async () => {
      const mockFile = { id: 'file-1' };
      mockPrisma.file.delete.mockResolvedValue(mockFile);

      const result = await repository.delete('file-1');

      expect(mockPrisma.file.delete).toHaveBeenCalledWith({ where: { id: 'file-1' } });
      expect(result).toEqual(mockFile);
    });
  });

  describe('checkDuplicateFilename', () => {
    it('should return true when a duplicate exists', async () => {
      mockPrisma.file.count.mockResolvedValue(1);

      const result = await repository.checkDuplicateFilename('user-1', 'test.pdf');

      expect(mockPrisma.file.count).toHaveBeenCalledWith({
        where: { userId: 'user-1', sanitizedFilename: 'test.pdf' },
      });
      expect(result).toBe(true);
    });

    it('should return false when no duplicate exists', async () => {
      mockPrisma.file.count.mockResolvedValue(0);

      const result = await repository.checkDuplicateFilename('user-1', 'unique.pdf');

      expect(result).toBe(false);
    });

    it('should exclude a specific file ID when checking duplicates', async () => {
      mockPrisma.file.count.mockResolvedValue(0);

      await repository.checkDuplicateFilename('user-1', 'test.pdf', 'file-to-exclude');

      expect(mockPrisma.file.count).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          sanitizedFilename: 'test.pdf',
          id: { not: 'file-to-exclude' },
        },
      });
    });
  });

  describe('sumFileSizesByUser', () => {
    it('should return total file size for user', async () => {
      mockPrisma.file.aggregate.mockResolvedValue({
        _sum: { fileSize: BigInt(5000) },
      });

      const result = await repository.sumFileSizesByUser('user-1');

      expect(mockPrisma.file.aggregate).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        _sum: { fileSize: true },
      });
      expect(result).toBe(BigInt(5000));
    });

    it('should return 0 when user has no files', async () => {
      mockPrisma.file.aggregate.mockResolvedValue({
        _sum: { fileSize: null },
      });

      const result = await repository.sumFileSizesByUser('user-1');

      expect(result).toBe(BigInt(0));
    });
  });
});
