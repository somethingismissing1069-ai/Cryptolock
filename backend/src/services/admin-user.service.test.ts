import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminUserService, UserListQuery } from './admin-user.service';
import { TokenRepository } from '../repositories/token.repository';
import { AuditRepository } from '../repositories/audit.repository';
import { NotFoundError } from '../utils/errors';

// Mock getPrismaClient
vi.mock('../config/database', () => ({
  getPrismaClient: vi.fn(() => mockPrisma),
}));

// Mock Prisma client
const mockPrisma = {
  user: {
    count: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
};

// Mock repositories
const mockTokenRepo = {
  revokeAllForUser: vi.fn(),
} as unknown as TokenRepository;

const mockAuditRepo = {
  log: vi.fn(),
} as unknown as AuditRepository;

describe('AdminUserService', () => {
  let service: AdminUserService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AdminUserService(mockTokenRepo, mockAuditRepo);
  });

  describe('getUsers', () => {
    it('should return paginated users with file count and storage', async () => {
      mockPrisma.user.count.mockResolvedValue(2);
      mockPrisma.user.findMany.mockResolvedValue([
        {
          id: 'user-1',
          email: 'alice@example.com',
          name: 'Alice',
          createdAt: new Date('2024-01-01'),
          status: 'active',
          _count: { files: 3 },
          files: [{ fileSize: BigInt(100) }, { fileSize: BigInt(200) }, { fileSize: BigInt(300) }],
        },
        {
          id: 'user-2',
          email: 'bob@example.com',
          name: 'Bob',
          createdAt: new Date('2024-01-02'),
          status: 'active',
          _count: { files: 0 },
          files: [],
        },
      ]);

      const result = await service.getUsers({});

      expect(result.data).toHaveLength(2);
      expect(result.data[0].fileCount).toBe(3);
      expect(result.data[0].totalStorage).toBe(BigInt(600));
      expect(result.data[1].fileCount).toBe(0);
      expect(result.data[1].totalStorage).toBe(BigInt(0));
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
      expect(result.totalPages).toBe(1);
    });

    it('should use default page size of 20', async () => {
      mockPrisma.user.count.mockResolvedValue(0);
      mockPrisma.user.findMany.mockResolvedValue([]);

      await service.getUsers({});

      expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 20 })
      );
    });

    it('should cap page size at 100', async () => {
      mockPrisma.user.count.mockResolvedValue(0);
      mockPrisma.user.findMany.mockResolvedValue([]);

      await service.getUsers({ pageSize: 200 });

      expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 100 })
      );
    });

    it('should apply case-insensitive search on email and name', async () => {
      mockPrisma.user.count.mockResolvedValue(0);
      mockPrisma.user.findMany.mockResolvedValue([]);

      await service.getUsers({ search: 'alice' });

      expect(mockPrisma.user.count).toHaveBeenCalledWith({
        where: {
          OR: [
            { email: { contains: 'alice', mode: 'insensitive' } },
            { name: { contains: 'alice', mode: 'insensitive' } },
          ],
        },
      });
    });

    it('should sort by specified field and order', async () => {
      mockPrisma.user.count.mockResolvedValue(0);
      mockPrisma.user.findMany.mockResolvedValue([]);

      await service.getUsers({ sortBy: 'email', sortOrder: 'asc' });

      expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { email: 'asc' } })
      );
    });

    it('should default sort to createdAt desc', async () => {
      mockPrisma.user.count.mockResolvedValue(0);
      mockPrisma.user.findMany.mockResolvedValue([]);

      await service.getUsers({});

      expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { createdAt: 'desc' } })
      );
    });

    it('should calculate correct skip offset for pagination', async () => {
      mockPrisma.user.count.mockResolvedValue(50);
      mockPrisma.user.findMany.mockResolvedValue([]);

      await service.getUsers({ page: 3, pageSize: 10 });

      expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 10 })
      );
    });

    it('should exclude passwordHash from response', async () => {
      mockPrisma.user.count.mockResolvedValue(1);
      mockPrisma.user.findMany.mockResolvedValue([
        {
          id: 'user-1',
          email: 'test@example.com',
          name: 'Test',
          createdAt: new Date(),
          status: 'active',
          _count: { files: 0 },
          files: [],
        },
      ]);

      const result = await service.getUsers({});

      // The select clause should not include passwordHash
      const selectArg = mockPrisma.user.findMany.mock.calls[0][0].select;
      expect(selectArg).not.toHaveProperty('passwordHash');
      // Verify response doesn't contain it
      expect(result.data[0]).not.toHaveProperty('passwordHash');
    });
  });

  describe('getUserById', () => {
    it('should return user detail with file count and storage', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'alice@example.com',
        name: 'Alice',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-06-01'),
        status: 'active',
        _count: { files: 2 },
        files: [{ fileSize: BigInt(500) }, { fileSize: BigInt(1500) }],
      });

      const result = await service.getUserById('user-1');

      expect(result.id).toBe('user-1');
      expect(result.email).toBe('alice@example.com');
      expect(result.fileCount).toBe(2);
      expect(result.totalStorage).toBe(BigInt(2000));
      expect(result.updatedAt).toEqual(new Date('2024-06-01'));
      expect(result.status).toBe('active');
    });

    it('should throw NotFoundError for non-existent user', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getUserById('non-existent')).rejects.toThrow(NotFoundError);
      await expect(service.getUserById('non-existent')).rejects.toThrow('User not found');
    });

    it('should exclude passwordHash from response', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
        name: 'Test',
        createdAt: new Date(),
        updatedAt: new Date(),
        status: 'active',
        _count: { files: 0 },
        files: [],
      });

      const result = await service.getUserById('user-1');

      expect(result).not.toHaveProperty('passwordHash');
      // Verify select doesn't include passwordHash
      const selectArg = mockPrisma.user.findUnique.mock.calls[0][0].select;
      expect(selectArg).not.toHaveProperty('passwordHash');
    });
  });

  describe('updateUserStatus', () => {
    it('should update user status to disabled and revoke tokens', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-1', status: 'active' });
      mockPrisma.user.update.mockResolvedValue({ id: 'user-1', status: 'disabled' });

      await service.updateUserStatus('user-1', 'disabled', 'admin-1', '192.168.1.1');

      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { status: 'disabled' },
      });
      expect(mockTokenRepo.revokeAllForUser).toHaveBeenCalledWith('user-1');
      expect(mockAuditRepo.log).toHaveBeenCalledWith({
        userId: 'admin-1',
        action: 'admin.user_status_change',
        resourceType: 'user',
        resourceId: 'user-1',
        ipAddress: '192.168.1.1',
      });
    });

    it('should update user status to active without revoking tokens', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-1', status: 'disabled' });
      mockPrisma.user.update.mockResolvedValue({ id: 'user-1', status: 'active' });

      await service.updateUserStatus('user-1', 'active', 'admin-1', '10.0.0.1');

      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { status: 'active' },
      });
      expect(mockTokenRepo.revokeAllForUser).not.toHaveBeenCalled();
      expect(mockAuditRepo.log).toHaveBeenCalledWith({
        userId: 'admin-1',
        action: 'admin.user_status_change',
        resourceType: 'user',
        resourceId: 'user-1',
        ipAddress: '10.0.0.1',
      });
    });

    it('should throw NotFoundError if user does not exist', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updateUserStatus('non-existent', 'disabled', 'admin-1', '127.0.0.1')
      ).rejects.toThrow(NotFoundError);
      await expect(
        service.updateUserStatus('non-existent', 'disabled', 'admin-1', '127.0.0.1')
      ).rejects.toThrow('User not found');
    });

    it('should always create audit log after status update', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-1', status: 'active' });
      mockPrisma.user.update.mockResolvedValue({ id: 'user-1', status: 'disabled' });

      await service.updateUserStatus('user-1', 'disabled', 'admin-1', '192.168.1.1');

      expect(mockAuditRepo.log).toHaveBeenCalledTimes(1);
    });
  });
});
