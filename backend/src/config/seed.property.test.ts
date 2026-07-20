import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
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
import { seedSuperAdmin } from './seed';

describe('Feature: admin-panel, Property 1: Super Admin Seed Idempotence and Uniqueness', () => {
  /**
   * **Validates: Requirements 1.1, 1.3, 1.5, 1.6**
   *
   * For any initial database state (empty, or with an existing super_admin record),
   * calling seedSuperAdmin() any number of times should result in exactly one record
   * with role = "super_admin" in the database, and if a super_admin already existed,
   * its password hash should remain unchanged.
   */

  let createdRecords: Array<{ email: string; passwordHash: string; role: string; status: string }>;

  const mockPrisma = {
    user: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    createdRecords = [];
    (getPrismaClient as ReturnType<typeof vi.fn>).mockReturnValue(mockPrisma);
  });

  afterEach(() => {
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
  });

  it('should result in exactly one super_admin record regardless of how many times seedSuperAdmin is called', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.emailAddress(),
        fc.string({ minLength: 1, maxLength: 72 }),
        fc.integer({ min: 1, max: 5 }),
        fc.boolean(),
        async (email, password, callCount, hasExistingSuperAdmin) => {
          // Reset state for each iteration
          vi.clearAllMocks();
          createdRecords = [];

          process.env.ADMIN_EMAIL = email;
          process.env.ADMIN_PASSWORD = password;

          // Use a pre-computed hash to avoid expensive bcrypt calls per iteration
          const existingHash = '$2b$12$LJ3m4ys2Kn8ZUQF3Z0j3OeRm0B5T1xQvH1nL9B7sD8kP2wF6.XYZW';

          const existingSuperAdmin = hasExistingSuperAdmin
            ? { id: 'existing-id', email: 'existing@test.com', passwordHash: existingHash, role: 'super_admin' }
            : null;

          // Track creates to simulate DB state
          let superAdminCreated = hasExistingSuperAdmin;

          mockPrisma.user.findFirst.mockImplementation(async () => {
            if (superAdminCreated) {
              return existingSuperAdmin ?? { id: 'new-id', ...createdRecords[0] };
            }
            return null;
          });

          mockPrisma.user.create.mockImplementation(async ({ data }: { data: any }) => {
            superAdminCreated = true;
            createdRecords.push(data);
            return { id: 'new-id', ...data };
          });

          // Call seedSuperAdmin multiple times
          for (let i = 0; i < callCount; i++) {
            await seedSuperAdmin();
          }

          // Property: at most one create should have happened
          if (hasExistingSuperAdmin) {
            // If super_admin already existed, no new records should be created
            expect(createdRecords.length).toBe(0);
          } else {
            // If no super_admin existed, exactly one record should be created
            expect(createdRecords.length).toBe(1);
            expect(createdRecords[0].role).toBe('super_admin');
          }

          // Property: total super_admin records is always exactly 1
          const totalSuperAdmins = (hasExistingSuperAdmin ? 1 : 0) + createdRecords.length;
          expect(totalSuperAdmins).toBe(1);

          // Property: if super_admin already existed, its password hash is unchanged
          if (hasExistingSuperAdmin && existingSuperAdmin) {
            // create was never called, so existing record is untouched
            expect(mockPrisma.user.create).not.toHaveBeenCalled();
            expect(existingSuperAdmin.passwordHash).toBe(existingHash);
          }
        }
      ),
      { numRuns: 100 }
    );
  }, 60000);

  it('should skip seeding when environment variables are missing', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('email-only', 'password-only', 'neither'),
        fc.emailAddress(),
        fc.string({ minLength: 1, maxLength: 72 }),
        async (missingCase, email, password) => {
          vi.clearAllMocks();

          // Set env vars based on the case
          delete process.env.ADMIN_EMAIL;
          delete process.env.ADMIN_PASSWORD;

          if (missingCase === 'email-only') {
            process.env.ADMIN_EMAIL = email;
          } else if (missingCase === 'password-only') {
            process.env.ADMIN_PASSWORD = password;
          }
          // 'neither' leaves both unset

          await seedSuperAdmin();

          // Property: no DB interaction should occur when env vars are missing
          expect(mockPrisma.user.findFirst).not.toHaveBeenCalled();
          expect(mockPrisma.user.create).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('Feature: admin-panel, Property 2: Password Hashing Correctness', () => {
  /**
   * **Validates: Requirements 1.2**
   *
   * For any valid password string used for Super Admin provisioning, the stored
   * password hash should be a valid bcrypt hash with a cost factor of at least 12,
   * and bcrypt.compare(originalPassword, storedHash) should return true.
   */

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

  it('should store a valid bcrypt hash with cost >= 12 that matches the original password', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.emailAddress(),
        // bcrypt has a 72-byte limit; generate passwords within reasonable range
        fc.string({ minLength: 1, maxLength: 50 }).filter((s) => s.length > 0),
        async (email, password) => {
          vi.clearAllMocks();

          process.env.ADMIN_EMAIL = email;
          process.env.ADMIN_PASSWORD = password;

          // Simulate empty DB (no existing super_admin)
          mockPrisma.user.findFirst.mockResolvedValue(null);

          let storedHash: string | null = null;
          mockPrisma.user.create.mockImplementation(async ({ data }: { data: any }) => {
            storedHash = data.passwordHash;
            return { id: 'new-id', ...data };
          });

          await seedSuperAdmin();

          // Property: a record was created
          expect(storedHash).not.toBeNull();

          // Property: stored hash is a valid bcrypt hash
          // bcrypt hashes start with $2b$ or $2a$ and have 60 characters
          expect(storedHash!).toMatch(/^\$2[aby]\$/);
          expect(storedHash!.length).toBe(60);

          // Property: cost factor is at least 12
          const rounds = bcrypt.getRounds(storedHash!);
          expect(rounds).toBeGreaterThanOrEqual(12);

          // Property: bcrypt.compare with original password returns true
          const isValid = await bcrypt.compare(password, storedHash!);
          expect(isValid).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  }, 120000);
});
