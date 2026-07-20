/**
 * Property-Based Tests for Admin Auth Service
 *
 * Feature: admin-panel
 * Properties 3, 4, 5, 6
 *
 * Uses fast-check with Vitest. bcrypt.compare is mocked for performance
 * since property tests run 100+ iterations.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import jwt from 'jsonwebtoken';
import { AdminAuthService } from './admin-auth.service';
import { AuthenticationError } from '../utils/errors';
import { adminLoginAttempts, adminRateLimiter } from '../middleware/adminRateLimiter.middleware';
import { Request, Response, NextFunction } from 'express';

// ─── Mocks ──────────────────────────────────────────────────────────────────

vi.mock('bcrypt', () => ({
  default: {
    compare: vi.fn(),
    hashSync: vi.fn(() => '$2b$12$mockedhash'),
  },
  compare: vi.fn(),
  hashSync: vi.fn(() => '$2b$12$mockedhash'),
}));

import bcrypt from 'bcrypt';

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

const JWT_SECRET = 'test-property-jwt-secret';

function createService() {
  return new AdminAuthService(
    mockUserRepo as any,
    mockTokenRepo as any,
    mockAuditRepo as any,
    JWT_SECRET
  );
}

// ─── Generators ─────────────────────────────────────────────────────────────

/** Generate valid email addresses */
const emailArb = fc.tuple(
  fc.stringMatching(/^[a-z][a-z0-9]{2,10}$/),
  fc.stringMatching(/^[a-z]{2,6}$/)
).map(([local, domain]) => `${local}@${domain}.com`);

/** Generate non-empty password strings */
const passwordArb = fc.string({ minLength: 1, maxLength: 50 });

/** Generate valid IPv4 addresses */
const ipArb = fc.tuple(
  fc.integer({ min: 1, max: 255 }),
  fc.integer({ min: 0, max: 255 }),
  fc.integer({ min: 0, max: 255 }),
  fc.integer({ min: 0, max: 255 })
).map(([a, b, c, d]) => `${a}.${b}.${c}.${d}`);

/** Generate UUID-like admin IDs */
const uuidArb = fc.uuid();

// ─── Property 3: Admin JWT Contains Role Claim ──────────────────────────────

describe('Feature: admin-panel, Property 3: Admin JWT Contains Role Claim', () => {
  /**
   * Validates: Requirements 2.2
   *
   * For any successful admin login with valid Super Admin credentials,
   * the returned access token when decoded should contain a `role` field
   * equal to "super_admin" and an expiration time within 15 minutes of
   * the issued-at time.
   */
  it('should contain role "super_admin" and exp within 15 minutes of iat for any valid login', async () => {
    await fc.assert(
      fc.asyncProperty(
        emailArb,
        passwordArb,
        ipArb,
        uuidArb,
        async (email, password, ip, userId) => {
          // Setup
          vi.clearAllMocks();
          mockTokenRepo.create.mockResolvedValue({});
          mockAuditRepo.log.mockResolvedValue({});

          const adminUser = {
            id: userId,
            email,
            passwordHash: '$2b$12$fakehash',
            name: 'Admin',
            role: 'super_admin',
            status: 'active',
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          mockUserRepo.findByEmail.mockResolvedValue(adminUser);
          // Mock bcrypt.compare to return true for valid credentials
          (bcrypt.compare as any).mockResolvedValue(true);

          const service = createService();
          const result = await service.login(email, password, ip);

          // Verify JWT structure
          const decoded = jwt.verify(result.accessToken, JWT_SECRET) as any;

          // Role must be super_admin
          expect(decoded.role).toBe('super_admin');

          // Sub must be the user ID
          expect(decoded.sub).toBe(userId);

          // Expiration must be within 15 minutes (900 seconds) of issued-at
          expect(decoded.iat).toBeDefined();
          expect(decoded.exp).toBeDefined();
          const diffSeconds = decoded.exp - decoded.iat;
          expect(diffSeconds).toBe(900); // exactly 15 minutes
        }
      ),
      { numRuns: 100 }
    );
  }, 60000);
});

// ─── Property 4: Invalid Credentials Produce Uniform Error ──────────────────

describe('Feature: admin-panel, Property 4: Invalid Credentials Produce Uniform Error', () => {
  /**
   * Validates: Requirements 2.3
   *
   * For any login attempt with either an incorrect email or incorrect
   * password (or both), the Admin Auth Service should return the same
   * error message "Invalid credentials" with status 401, without
   * distinguishing whether the email or password was incorrect.
   */
  it('should return uniform "Invalid credentials" error with 401 for any invalid credential combination', async () => {
    await fc.assert(
      fc.asyncProperty(
        emailArb,
        passwordArb,
        ipArb,
        // failureMode: 0 = non-existent email, 1 = wrong password, 2 = non-admin role
        fc.integer({ min: 0, max: 2 }),
        async (email, password, ip, failureMode) => {
          // Setup
          vi.clearAllMocks();
          mockTokenRepo.create.mockResolvedValue({});
          mockAuditRepo.log.mockResolvedValue({});

          const service = createService();

          if (failureMode === 0) {
            // Email not found
            mockUserRepo.findByEmail.mockResolvedValue(null);
            (bcrypt.compare as any).mockResolvedValue(false);
          } else if (failureMode === 1) {
            // User exists with super_admin role but wrong password
            mockUserRepo.findByEmail.mockResolvedValue({
              id: 'admin-id',
              email,
              passwordHash: '$2b$12$fakehash',
              name: 'Admin',
              role: 'super_admin',
              status: 'active',
              createdAt: new Date(),
              updatedAt: new Date(),
            });
            (bcrypt.compare as any).mockResolvedValue(false);
          } else {
            // User exists but is not super_admin
            mockUserRepo.findByEmail.mockResolvedValue({
              id: 'user-id',
              email,
              passwordHash: '$2b$12$fakehash',
              name: 'Regular User',
              role: 'user',
              status: 'active',
              createdAt: new Date(),
              updatedAt: new Date(),
            });
            (bcrypt.compare as any).mockResolvedValue(true);
          }

          try {
            await service.login(email, password, ip);
            // Should not reach here
            expect.fail('Expected AuthenticationError to be thrown');
          } catch (error: any) {
            // Must always be the same error message
            expect(error).toBeInstanceOf(AuthenticationError);
            expect(error.message).toBe('Invalid credentials');
            expect(error.statusCode).toBe(401);
          }
        }
      ),
      { numRuns: 100 }
    );
  }, 60000);
});

// ─── Property 5: Admin Login Rate Limiting ──────────────────────────────────

describe('Feature: admin-panel, Property 5: Admin Login Rate Limiting', () => {
  /**
   * Validates: Requirements 2.7
   *
   * For any IP address, after 5 failed admin login attempts within a
   * 15-minute window, all subsequent login attempts from that IP within
   * the same window should be rejected with a 429 status, regardless of
   * whether the credentials are valid.
   */
  beforeEach(() => {
    adminLoginAttempts.clear();
  });

  it('should reject with 429 after 5 attempts from same IP within 15-minute window', async () => {
    await fc.assert(
      fc.asyncProperty(
        ipArb,
        fc.integer({ min: 1, max: 10 }), // additional attempts after the first 5
        async (ip, extraAttempts) => {
          adminLoginAttempts.clear();

          // Helper to invoke the rate limiter middleware
          function invokeRateLimiter(ipAddr: string): Promise<{ statusCode?: number; passed: boolean; body?: any }> {
            return new Promise((resolve) => {
              const req = { ip: ipAddr } as Request;
              let resolved = false;
              const res = {
                status: (code: number) => ({
                  json: (body: any) => {
                    resolved = true;
                    resolve({ statusCode: code, passed: false, body });
                  },
                }),
              } as any as Response;
              const next: NextFunction = () => {
                resolved = true;
                resolve({ passed: true });
              };
              adminRateLimiter(req, res, next);
            });
          }

          // Make 5 attempts — all should pass through
          for (let i = 0; i < 5; i++) {
            const result = await invokeRateLimiter(ip);
            expect(result.passed).toBe(true);
          }

          // All subsequent attempts within the window should be rejected with 429
          for (let i = 0; i < extraAttempts; i++) {
            const result = await invokeRateLimiter(ip);
            expect(result.passed).toBe(false);
            expect(result.statusCode).toBe(429);
          }
        }
      ),
      { numRuns: 100 }
    );
  }, 60000);
});

// ─── Property 6: Admin Login Audit Logging ──────────────────────────────────

describe('Feature: admin-panel, Property 6: Admin Login Audit Logging', () => {
  /**
   * Validates: Requirements 2.5, 2.6
   *
   * For any admin login attempt (successful or failed), an audit log record
   * should be created with action "admin.login" (success) or "admin.login_failed"
   * (failure), the correct IP address, and the admin user ID (for success)
   * or null userId (for failure).
   */
  it('should create audit log with correct action, IP, and userId for any login attempt', async () => {
    await fc.assert(
      fc.asyncProperty(
        emailArb,
        passwordArb,
        ipArb,
        uuidArb,
        fc.boolean(), // whether the login succeeds or fails
        async (email, password, ip, userId, isSuccess) => {
          // Setup
          vi.clearAllMocks();
          mockTokenRepo.create.mockResolvedValue({});
          mockAuditRepo.log.mockResolvedValue({});

          const service = createService();

          if (isSuccess) {
            // Successful login
            const adminUser = {
              id: userId,
              email,
              passwordHash: '$2b$12$fakehash',
              name: 'Admin',
              role: 'super_admin',
              status: 'active',
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            mockUserRepo.findByEmail.mockResolvedValue(adminUser);
            (bcrypt.compare as any).mockResolvedValue(true);

            await service.login(email, password, ip);

            // Verify audit log for successful login
            expect(mockAuditRepo.log).toHaveBeenCalledWith(
              expect.objectContaining({
                userId: userId,
                action: 'admin.login',
                ipAddress: ip,
              })
            );
          } else {
            // Failed login — email not found
            mockUserRepo.findByEmail.mockResolvedValue(null);
            (bcrypt.compare as any).mockResolvedValue(false);

            try {
              await service.login(email, password, ip);
              expect.fail('Expected error');
            } catch {
              // expected
            }

            // Verify audit log for failed login
            expect(mockAuditRepo.log).toHaveBeenCalledWith(
              expect.objectContaining({
                userId: null,
                action: 'admin.login_failed',
                ipAddress: ip,
              })
            );
          }
        }
      ),
      { numRuns: 100 }
    );
  }, 60000);
});
