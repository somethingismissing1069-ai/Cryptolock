import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { AuthenticationError, ForbiddenError } from '../utils/errors';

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

const JWT_SECRET = 'test-jwt-secret';

function createService() {
  return new AuthService(
    mockUserRepo as any,
    mockTokenRepo as any,
    mockAuditRepo as any,
    JWT_SECRET
  );
}

// ─── Test Data ──────────────────────────────────────────────────────────────

const USER_PASSWORD = 'ValidPass123!';
const USER_HASH = bcrypt.hashSync(USER_PASSWORD, 10);

const activeUser = {
  id: 'user-uuid-1234',
  email: 'active@example.com',
  passwordHash: USER_HASH,
  name: 'Active User',
  role: 'user',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const disabledUser = {
  id: 'user-uuid-5678',
  email: 'disabled@example.com',
  passwordHash: USER_HASH,
  name: 'Disabled User',
  role: 'user',
  status: 'disabled',
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockTokenRepo.create.mockResolvedValue({});
    mockAuditRepo.log.mockResolvedValue({});
    service = createService();
  });

  describe('login', () => {
    it('should return token pair for valid active user credentials', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(activeUser);

      const result = await service.login(
        { email: 'active@example.com', password: USER_PASSWORD },
        '127.0.0.1'
      );

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
    });

    it('should throw AuthenticationError for invalid credentials', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nobody@example.com', password: 'wrong' }, '127.0.0.1')
      ).rejects.toThrow(AuthenticationError);
    });

    it('should throw ForbiddenError when disabled user attempts login with valid credentials', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(disabledUser);

      await expect(
        service.login({ email: 'disabled@example.com', password: USER_PASSWORD }, '127.0.0.1')
      ).rejects.toThrow(ForbiddenError);

      await expect(
        service.login({ email: 'disabled@example.com', password: USER_PASSWORD }, '127.0.0.1')
      ).rejects.toThrow('Account is disabled');
    });

    it('should throw AuthenticationError (not ForbiddenError) for disabled user with wrong password', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(disabledUser);

      await expect(
        service.login({ email: 'disabled@example.com', password: 'wrong-password' }, '127.0.0.1')
      ).rejects.toThrow(AuthenticationError);
    });
  });
});
