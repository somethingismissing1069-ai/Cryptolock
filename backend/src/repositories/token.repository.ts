import { PrismaClient, RefreshToken } from '@prisma/client';
import { getPrismaClient } from '../config/database';

export interface CreateTokenInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

/**
 * Repository for RefreshToken data access using Prisma.
 */
export class TokenRepository {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = getPrismaClient();
  }

  /**
   * Create a new refresh token record.
   */
  async create(input: CreateTokenInput): Promise<RefreshToken> {
    return this.prisma.refreshToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
  }

  /**
   * Find a refresh token by its hash.
   * Returns null if not found.
   */
  async findByHash(tokenHash: string): Promise<RefreshToken | null> {
    return this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });
  }

  /**
   * Revoke a single refresh token by setting revokedAt to now.
   */
  async revoke(id: string): Promise<RefreshToken> {
    return this.prisma.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Revoke all refresh tokens for a given user.
   * Used for token reuse detection (potential theft).
   */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Delete all expired refresh tokens from the database.
   * Used for periodic cleanup.
   */
  async deleteExpired(): Promise<number> {
    const result = await this.prisma.refreshToken.deleteMany({
      where: {
        expiresAt: { lt: new Date() },
      },
    });
    return result.count;
  }
}
