import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';

/**
 * Feature: admin-panel, Property 17: Schema Default Values
 *
 * For any user created without explicitly setting role or status fields,
 * the role should default to "user" and the status should default to "active".
 *
 * Validates: Requirements 9.1, 9.2
 */

// Mock the database module to intercept Prisma calls
const mockCreate = vi.fn();

vi.mock('../config/database', () => ({
  getPrismaClient: () => ({
    user: {
      create: mockCreate,
    },
  }),
}));

describe('Feature: admin-panel, Property 17: Schema Default Values', () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it('should default role to "user" and status to "active" when creating a user without specifying those fields', async () => {
    // Configure mock to simulate Prisma applying schema defaults
    mockCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
      return {
        id: 'generated-uuid',
        email: data.email,
        passwordHash: data.passwordHash,
        name: data.name,
        // Simulate Prisma schema defaults: role defaults to "user", status defaults to "active"
        role: data.role ?? 'user',
        status: data.status ?? 'active',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });

    const { UserRepository } = await import('./user.repository');
    const repo = new UserRepository();

    await fc.assert(
      fc.asyncProperty(
        fc.record({
          email: fc.emailAddress(),
          name: fc.string({ minLength: 1, maxLength: 100 }).filter((s) => s.trim().length > 0),
          passwordHash: fc.string({ minLength: 60, maxLength: 60 }),
        }),
        async (input) => {
          mockCreate.mockClear();

          const result = await repo.create({
            email: input.email,
            passwordHash: input.passwordHash,
            name: input.name,
          });

          // Verify the create call does NOT include role or status in the data payload
          const createCallArgs = mockCreate.mock.calls[0][0];
          expect(createCallArgs.data).not.toHaveProperty('role');
          expect(createCallArgs.data).not.toHaveProperty('status');

          // Verify the returned user has the correct schema defaults applied
          expect(result.role).toBe('user');
          expect(result.status).toBe('active');
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should apply schema defaults for role and status independently of other user fields', async () => {
    mockCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
      return {
        id: 'generated-uuid',
        email: data.email,
        passwordHash: data.passwordHash,
        name: data.name,
        role: data.role ?? 'user',
        status: data.status ?? 'active',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });

    const { UserRepository } = await import('./user.repository');
    const repo = new UserRepository();

    await fc.assert(
      fc.asyncProperty(
        fc.record({
          email: fc.emailAddress(),
          name: fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9 ]{0,98}[a-zA-Z0-9]$/),
          passwordHash: fc.stringOf(fc.constantFrom(...'abcdef0123456789$./'), {
            minLength: 60,
            maxLength: 60,
          }),
        }),
        async (input) => {
          mockCreate.mockClear();

          const result = await repo.create({
            email: input.email,
            passwordHash: input.passwordHash,
            name: input.name,
          });

          // The schema default for role is always "user" (not any other value)
          expect(result.role).toBe('user');
          expect(result.role).not.toBe('super_admin');
          expect(result.role).not.toBe('admin');

          // The schema default for status is always "active" (not "disabled" or other values)
          expect(result.status).toBe('active');
          expect(result.status).not.toBe('disabled');
          expect(result.status).not.toBe('inactive');
        },
      ),
      { numRuns: 100 },
    );
  });
});
