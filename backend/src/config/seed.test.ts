import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import bcrypt from 'bcrypt';

// Mock the database module
vi.mock('./database', () => ({
  getPrismaClient: vi.fn(),
}));

// Mock the logger
vi.mock('../utils/logger', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import { getPrismaClient } from './database';
import logger from '../utils/logger';
import { seedSuperAdmin } from './seed';

describe('seedSuperAdmin', () => {
  const mockPrisma = {
    user: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  afterEach(() => {
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
  });

  it('should log warning and return early if ADMIN_EMAIL is not set', async () => {
    process.env.ADMIN_PASSWORD = 'password123';

    await seedSuperAdmin();

    expect(logger.warn).toHaveBeenCalledWith(
      'ADMIN_EMAIL or ADMIN_PASSWORD not set. Skipping Super Admin seeding.'
    );
    expect(mockPrisma.user.findFirst).not.toHaveBeenCalled();
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it('should log warning and return early if ADMIN_PASSWORD is not set', async () => {
    process.env.ADMIN_EMAIL = 'admin@example.com';

    await seedSuperAdmin();

    expect(logger.warn).toHaveBeenCalledWith(
      'ADMIN_EMAIL or ADMIN_PASSWORD not set. Skipping Super Admin seeding.'
    );
    expect(mockPrisma.user.findFirst).not.toHaveBeenCalled();
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it('should log warning and return early if both env vars are missing', async () => {
    await seedSuperAdmin();

    expect(logger.warn).toHaveBeenCalledWith(
      'ADMIN_EMAIL or ADMIN_PASSWORD not set. Skipping Super Admin seeding.'
    );
    expect(mockPrisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('should skip creation if a super_admin already exists', async () => {
    process.env.ADMIN_EMAIL = 'admin@example.com';
    process.env.ADMIN_PASSWORD = 'securePassword123';

    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'existing-id',
      email: 'admin@example.com',
      role: 'super_admin',
    });

    await seedSuperAdmin();

    expect(mockPrisma.user.findFirst).toHaveBeenCalledWith({
      where: { role: 'super_admin' },
    });
    expect(logger.info).toHaveBeenCalledWith('Super Admin already exists. Skipping seeding.');
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it('should create super_admin with hashed password if none exists', async () => {
    process.env.ADMIN_EMAIL = 'admin@example.com';
    process.env.ADMIN_PASSWORD = 'securePassword123';

    mockPrisma.user.findFirst.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'new-id',
      email: 'admin@example.com',
      role: 'super_admin',
      status: 'active',
    });

    await seedSuperAdmin();

    expect(mockPrisma.user.create).toHaveBeenCalledTimes(1);

    const createCall = mockPrisma.user.create.mock.calls[0][0];
    expect(createCall.data.email).toBe('admin@example.com');
    expect(createCall.data.name).toBe('Super Admin');
    expect(createCall.data.role).toBe('super_admin');
    expect(createCall.data.status).toBe('active');

    // Verify the stored hash is a valid bcrypt hash
    const storedHash = createCall.data.passwordHash;
    const isValid = await bcrypt.compare('securePassword123', storedHash);
    expect(isValid).toBe(true);

    // Verify bcrypt cost factor is 12
    const rounds = bcrypt.getRounds(storedHash);
    expect(rounds).toBe(12);

    expect(logger.info).toHaveBeenCalledWith('Super Admin account seeded successfully.');
  });
});
