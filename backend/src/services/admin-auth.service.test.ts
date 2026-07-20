import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { AdminAuthService } from './admin-auth.service';
import { AuthenticationError } from '../utils/errors';

// ─── Mocks ──────────────────────────────────────────────────────────────────

const mockUserRepo = {
  findByEmail: vi.fn(),
  findById: vi.fn(),
  create: vi.fn(),
  updatePassword: vi.fn(),
  updateProfile: vi.fn(),
};

const mockTokenRepo = {
  create: vi.fn(),
  findByHash: vi.fn(),
  revoke: vi.fn(),
  revokeAllForUser: vi.fn(),
  deleteExpired: vi.fn(),
};

const mockAuditRepo = {
  log: vi.fn(),
};

const JWT_SECRET = 'test-jwt-secret-for-admin-auth';

function createService() {
  return new AdminAuthService(
    mockUserRepo as any,
    mockTokenRepo as any,
    mockAuditRepo as any,
    JWT_SECRET
  );
}

// ─── Test Data ──────────────────────────────────────────────────────────────

const ADMIN_PASSWORD = 'SuperSecure123!';
const ADMIN_HASH = bcrypt.hashSync(ADMIN_PASSWORD, 10);

const adminUser = {
  id: 'admin-uuid-1234',
  email: 'admin@example.com',
  passwordHash: ADMIN_HASH,
  name: 'Admin User',
  role: 'super_admin',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const regularUser = {
  id: 'user-uuid-5678',
  email: 'user@example.com',
  passwordHash: ADMIN_HASH,
  name: 'Regular User',
  role: 'user',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('AdminAuthService', () => {
  let service: AdminAuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockTokenRepo.create.mockResolvedValue({});
    mockAuditRepo.log.mockResolvedValue({});
    service = createService();
  });

  describe('login', () => {
    it('should return token pair for valid super_admin credentials', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(adminUser);

      const result = await service.login('admin@example.com', ADMIN_PASSWORD, '127.0.0.1');

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();

      // Verify JWT contains correct payload
      const decoded = jwt.verify(result.accessToken, JWT_SECRET) as any;
      expect(decoded.sub).toBe(adminUser.id);
      expect(decoded.email).toBe(adminUser.email);
      expect(decoded.role).toBe('super_admin');
    });

    it('should log successful login audit event', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(adminUser);

      await service.login('admin@example.com', ADMIN_PASSWORD, '192.168.1.1');

      expect(mockAuditRepo.log).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: adminUser.id,
          action: 'admin.login',
          resourceType: 'admin',
          ipAddress: '192.168.1.1',
        })
      );
    });

    it('should store refresh token hash in token repository', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(adminUser);

      await service.login('admin@example.com', ADMIN_PASSWORD, '127.0.0.1');

      expect(mockTokenRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: adminUser.id,
          tokenHash: expect.any(String),
          expiresAt: expect.any(Date),
        })
      );
    });

    it('should throw AuthenticationError for non-existent email', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(null);

      await expect(
        service.login('nonexistent@example.com', ADMIN_PASSWORD, '127.0.0.1')
      ).rejects.toThrow(AuthenticationError);

      await expect(
        service.login('nonexistent@example.com', ADMIN_PASSWORD, '127.0.0.1')
      ).rejects.toThrow('Invalid credentials');
    });

    it('should throw AuthenticationError for non-super_admin user', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(regularUser);

      await expect(
        service.login('user@example.com', ADMIN_PASSWORD, '127.0.0.1')
      ).rejects.toThrow(AuthenticationError);

      await expect(
        service.login('user@example.com', ADMIN_PASSWORD, '127.0.0.1')
      ).rejects.toThrow('Invalid credentials');
    });

    it('should throw AuthenticationError for wrong password', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(adminUser);

      await expect(
        service.login('admin@example.com', 'wrong-password', '127.0.0.1')
      ).rejects.toThrow(AuthenticationError);

      await expect(
        service.login('admin@example.com', 'wrong-password', '127.0.0.1')
      ).rejects.toThrow('Invalid credentials');
    });

    it('should log failed login audit event on credential mismatch', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(null);

      await expect(
        service.login('bad@example.com', 'whatever', '10.0.0.1')
      ).rejects.toThrow(AuthenticationError);

      expect(mockAuditRepo.log).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: null,
          action: 'admin.login_failed',
          resourceType: 'admin',
          resourceId: 'bad@example.com',
          ipAddress: '10.0.0.1',
        })
      );
    });

    it('should use uniform error message for email mismatch and password mismatch', async () => {
      // Non-existent email
      mockUserRepo.findByEmail.mockResolvedValue(null);
      try {
        await service.login('missing@example.com', 'pass', '127.0.0.1');
      } catch (e: any) {
        expect(e.message).toBe('Invalid credentials');
      }

      // Wrong password
      mockUserRepo.findByEmail.mockResolvedValue(adminUser);
      try {
        await service.login('admin@example.com', 'wrong', '127.0.0.1');
      } catch (e: any) {
        expect(e.message).toBe('Invalid credentials');
      }

      // Non-admin role
      mockUserRepo.findByEmail.mockResolvedValue(regularUser);
      try {
        await service.login('user@example.com', ADMIN_PASSWORD, '127.0.0.1');
      } catch (e: any) {
        expect(e.message).toBe('Invalid credentials');
      }
    });
  });

  describe('refreshToken', () => {
    it('should issue new token pair for valid refresh token', async () => {
      const storedToken = {
        id: 'token-id-1',
        userId: adminUser.id,
        tokenHash: 'some-hash',
        expiresAt: new Date(Date.now() + 86400000),
        revokedAt: null,
        createdAt: new Date(),
      };

      mockTokenRepo.findByHash.mockResolvedValue(storedToken);
      mockTokenRepo.revoke.mockResolvedValue({});
      mockUserRepo.findById.mockResolvedValue(adminUser);

      const result = await service.refreshToken('some-token');

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();

      const decoded = jwt.verify(result.accessToken, JWT_SECRET) as any;
      expect(decoded.role).toBe('super_admin');
    });

    it('should revoke old token and create new one', async () => {
      const storedToken = {
        id: 'token-id-1',
        userId: adminUser.id,
        tokenHash: 'some-hash',
        expiresAt: new Date(Date.now() + 86400000),
        revokedAt: null,
        createdAt: new Date(),
      };

      mockTokenRepo.findByHash.mockResolvedValue(storedToken);
      mockTokenRepo.revoke.mockResolvedValue({});
      mockUserRepo.findById.mockResolvedValue(adminUser);

      await service.refreshToken('some-token');

      expect(mockTokenRepo.revoke).toHaveBeenCalledWith('token-id-1');
      expect(mockTokenRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: adminUser.id,
          tokenHash: expect.any(String),
          expiresAt: expect.any(Date),
        })
      );
    });

    it('should throw AuthenticationError for non-existent token', async () => {
      mockTokenRepo.findByHash.mockResolvedValue(null);

      await expect(service.refreshToken('invalid-token')).rejects.toThrow(
        AuthenticationError
      );
    });

    it('should revoke all tokens and throw on token reuse', async () => {
      const revokedToken = {
        id: 'token-id-1',
        userId: adminUser.id,
        tokenHash: 'some-hash',
        expiresAt: new Date(Date.now() + 86400000),
        revokedAt: new Date(),
        createdAt: new Date(),
      };

      mockTokenRepo.findByHash.mockResolvedValue(revokedToken);
      mockTokenRepo.revokeAllForUser.mockResolvedValue(undefined);

      await expect(service.refreshToken('reused-token')).rejects.toThrow(
        'Token reuse detected, all sessions revoked'
      );

      expect(mockTokenRepo.revokeAllForUser).toHaveBeenCalledWith(adminUser.id);
    });

    it('should throw AuthenticationError for expired token', async () => {
      const expiredToken = {
        id: 'token-id-1',
        userId: adminUser.id,
        tokenHash: 'some-hash',
        expiresAt: new Date(Date.now() - 1000),
        revokedAt: null,
        createdAt: new Date(),
      };

      mockTokenRepo.findByHash.mockResolvedValue(expiredToken);

      await expect(service.refreshToken('expired-token')).rejects.toThrow(
        'Refresh token expired'
      );
    });

    it('should throw if user no longer has super_admin role', async () => {
      const storedToken = {
        id: 'token-id-1',
        userId: regularUser.id,
        tokenHash: 'some-hash',
        expiresAt: new Date(Date.now() + 86400000),
        revokedAt: null,
        createdAt: new Date(),
      };

      mockTokenRepo.findByHash.mockResolvedValue(storedToken);
      mockTokenRepo.revoke.mockResolvedValue({});
      mockUserRepo.findById.mockResolvedValue(regularUser);

      await expect(service.refreshToken('some-token')).rejects.toThrow(
        AuthenticationError
      );
    });
  });

  describe('logout', () => {
    it('should revoke refresh token and log audit event', async () => {
      const storedToken = {
        id: 'token-id-1',
        userId: adminUser.id,
        tokenHash: 'some-hash',
        expiresAt: new Date(Date.now() + 86400000),
        revokedAt: null,
        createdAt: new Date(),
      };

      mockTokenRepo.findByHash.mockResolvedValue(storedToken);
      mockTokenRepo.revoke.mockResolvedValue({});

      await service.logout(adminUser.id, 'refresh-token-value', '127.0.0.1');

      expect(mockTokenRepo.revoke).toHaveBeenCalledWith('token-id-1');
      expect(mockAuditRepo.log).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: adminUser.id,
          action: 'admin.logout',
          resourceType: 'admin',
          resourceId: adminUser.id,
          ipAddress: '127.0.0.1',
        })
      );
    });

    it('should not throw if token is already revoked', async () => {
      const revokedToken = {
        id: 'token-id-1',
        userId: adminUser.id,
        tokenHash: 'some-hash',
        expiresAt: new Date(Date.now() + 86400000),
        revokedAt: new Date(),
        createdAt: new Date(),
      };

      mockTokenRepo.findByHash.mockResolvedValue(revokedToken);

      await expect(
        service.logout(adminUser.id, 'some-token', '127.0.0.1')
      ).resolves.not.toThrow();

      // Should not attempt to revoke an already-revoked token
      expect(mockTokenRepo.revoke).not.toHaveBeenCalled();
    });

    it('should not throw if token is not found', async () => {
      mockTokenRepo.findByHash.mockResolvedValue(null);

      await expect(
        service.logout(adminUser.id, 'missing-token', '127.0.0.1')
      ).resolves.not.toThrow();

      // Still logs audit event
      expect(mockAuditRepo.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'admin.logout',
        })
      );
    });
  });
});
