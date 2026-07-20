/**
 * Unit tests for user controller.
 * Tests getProfile and updateProfile handlers.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { getProfile, updateProfile } from './user.controller';

// Mock dependencies
vi.mock('../repositories/user.repository', () => {
  const mockFindById = vi.fn();
  const mockUpdateProfile = vi.fn();
  return {
    UserRepository: vi.fn().mockImplementation(() => ({
      findById: mockFindById,
      updateProfile: mockUpdateProfile,
    })),
    __mockFindById: mockFindById,
    __mockUpdateProfile: mockUpdateProfile,
  };
});

vi.mock('../repositories/audit.repository', () => {
  const mockLog = vi.fn().mockResolvedValue({});
  return {
    AuditRepository: vi.fn().mockImplementation(() => ({
      log: mockLog,
    })),
    __mockLog: mockLog,
  };
});

vi.mock('../config/database', () => {
  const mockAggregate = vi.fn();
  return {
    getPrismaClient: vi.fn().mockReturnValue({
      file: {
        aggregate: mockAggregate,
      },
    }),
    __mockAggregate: mockAggregate,
  };
});

// Import mocks after vi.mock declarations
const { __mockFindById } = await import('../repositories/user.repository') as any;
const { __mockUpdateProfile } = await import('../repositories/user.repository') as any;
const { __mockLog } = await import('../repositories/audit.repository') as any;
const { __mockAggregate } = await import('../config/database') as any;

function createMockRequest(overrides: Partial<Request> = {}): Request {
  return {
    user: { id: 'user-123', email: 'test@example.com' },
    body: {},
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  } as unknown as Request;
}

function createMockResponse(): Response {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
  return res;
}

describe('User Controller', () => {
  let next: NextFunction;

  beforeEach(() => {
    vi.clearAllMocks();
    next = vi.fn();
  });

  describe('getProfile', () => {
    it('should return profile data with storage usage', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        passwordHash: 'hashed-password',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-02'),
      };

      __mockFindById.mockResolvedValue(mockUser);
      __mockAggregate.mockResolvedValue({ _sum: { fileSize: BigInt(1024000) } });

      const req = createMockRequest();
      const res = createMockResponse();

      await getProfile(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        createdAt: new Date('2024-01-01'),
        storageUsed: 1024000,
      });
    });

    it('should return 0 storage usage when user has no files', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        passwordHash: 'hashed-password',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-02'),
      };

      __mockFindById.mockResolvedValue(mockUser);
      __mockAggregate.mockResolvedValue({ _sum: { fileSize: null } });

      const req = createMockRequest();
      const res = createMockResponse();

      await getProfile(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ storageUsed: 0 }),
      );
    });

    it('should exclude sensitive fields from response', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        passwordHash: 'super-secret-hash',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-02'),
      };

      __mockFindById.mockResolvedValue(mockUser);
      __mockAggregate.mockResolvedValue({ _sum: { fileSize: null } });

      const req = createMockRequest();
      const res = createMockResponse();

      await getProfile(req, res, next);

      const responseBody = (res.json as any).mock.calls[0][0];
      expect(responseBody).not.toHaveProperty('passwordHash');
      expect(responseBody).not.toHaveProperty('password_hash');
      expect(responseBody).not.toHaveProperty('updatedAt');
    });

    it('should call next with error when user is not authenticated', async () => {
      const req = createMockRequest({ user: undefined });
      const res = createMockResponse();

      await getProfile(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.objectContaining({
        statusCode: 401,
      }));
    });

    it('should call next with error when user is not found', async () => {
      __mockFindById.mockResolvedValue(null);

      const req = createMockRequest();
      const res = createMockResponse();

      await getProfile(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.objectContaining({
        statusCode: 404,
      }));
    });
  });

  describe('updateProfile', () => {
    it('should update profile and return updated data', async () => {
      const updatedUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Updated Name',
        passwordHash: 'hashed-password',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-03'),
      };

      __mockUpdateProfile.mockResolvedValue(updatedUser);
      __mockAggregate.mockResolvedValue({ _sum: { fileSize: BigInt(2048) } });

      const req = createMockRequest({ body: { name: 'Updated Name' } });
      const res = createMockResponse();

      await updateProfile(req, res, next);

      expect(__mockUpdateProfile).toHaveBeenCalledWith('user-123', { name: 'Updated Name' });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        id: 'user-123',
        email: 'test@example.com',
        name: 'Updated Name',
        createdAt: new Date('2024-01-01'),
        storageUsed: 2048,
      });
    });

    it('should create an audit log entry on profile update', async () => {
      const updatedUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'New Name',
        passwordHash: 'hashed-password',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-03'),
      };

      __mockUpdateProfile.mockResolvedValue(updatedUser);
      __mockAggregate.mockResolvedValue({ _sum: { fileSize: null } });

      const req = createMockRequest({ body: { name: 'New Name' } });
      const res = createMockResponse();

      await updateProfile(req, res, next);

      expect(__mockLog).toHaveBeenCalledWith(expect.objectContaining({
        userId: 'user-123',
        action: 'profile_update',
        resourceType: 'user',
        resourceId: 'user-123',
      }));
    });

    it('should exclude sensitive fields from update response', async () => {
      const updatedUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'New Name',
        passwordHash: 'secret-hash',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-03'),
      };

      __mockUpdateProfile.mockResolvedValue(updatedUser);
      __mockAggregate.mockResolvedValue({ _sum: { fileSize: null } });

      const req = createMockRequest({ body: { name: 'New Name' } });
      const res = createMockResponse();

      await updateProfile(req, res, next);

      const responseBody = (res.json as any).mock.calls[0][0];
      expect(responseBody).not.toHaveProperty('passwordHash');
      expect(responseBody).not.toHaveProperty('password_hash');
      expect(responseBody).not.toHaveProperty('updatedAt');
    });

    it('should call next with error when user is not authenticated', async () => {
      const req = createMockRequest({ user: undefined });
      const res = createMockResponse();

      await updateProfile(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.objectContaining({
        statusCode: 401,
      }));
    });
  });
});
