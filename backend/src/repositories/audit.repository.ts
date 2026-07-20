import { PrismaClient, AuditLog } from '@prisma/client';
import { getPrismaClient } from '../config/database';

export interface CreateAuditLogInput {
  userId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  ipAddress: string;
  timestamp?: Date;
}

export class AuditRepository {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = getPrismaClient();
  }

  /**
   * Create an audit log entry recording a security-relevant action.
   * @param input - Audit log fields including userId (nullable), action, resourceType, resourceId, ipAddress, and optional timestamp
   * @returns The created AuditLog record
   */
  async log(input: CreateAuditLogInput): Promise<AuditLog> {
    return this.prisma.auditLog.create({
      data: {
        userId: input.userId,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        ipAddress: input.ipAddress,
        timestamp: input.timestamp ?? new Date(),
      },
    });
  }
}
