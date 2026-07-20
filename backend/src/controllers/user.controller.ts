/**
 * User controller for CryptoLock.
 * Handles profile retrieval and update operations.
 *
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 15.5
 */
import { Request, Response, NextFunction } from 'express';
import { UserRepository } from '../repositories/user.repository';
import { AuditRepository } from '../repositories/audit.repository';
import { getPrismaClient } from '../config/database';
import { AuthenticationError, NotFoundError } from '../utils/errors';

const userRepository = new UserRepository();
const auditRepository = new AuditRepository();

/**
 * GET /api/user/profile
 *
 * Returns the authenticated user's profile data including storage usage.
 * Excludes sensitive fields: password_hash, encryption keys, token hashes, internal IDs.
 *
 * Requirements: 6.1, 6.2, 6.3
 */
export async function getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required');
    }

    const user = await userRepository.findById(req.user.id);

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Calculate storage usage: sum of original file sizes for the user
    const prisma = getPrismaClient();
    const storageResult = await prisma.file.aggregate({
      where: { userId: user.id },
      _sum: { fileSize: true },
    });

    const storageUsed = storageResult._sum.fileSize
      ? Number(storageResult._sum.fileSize)
      : 0;

    // Return profile data excluding sensitive fields
    res.status(200).json({
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      storageUsed,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/user/profile
 *
 * Updates the authenticated user's profile (name field).
 * Logs the update in the audit log.
 *
 * Requirements: 6.4, 6.5
 */
export async function updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required');
    }

    const { name } = req.body;

    const updatedUser = await userRepository.updateProfile(req.user.id, { name });

    // Audit log the profile update
    const ipAddress = (req.ip || req.socket.remoteAddress || '0.0.0.0') as string;
    await auditRepository.log({
      userId: req.user.id,
      action: 'profile_update',
      resourceType: 'user',
      resourceId: req.user.id,
      ipAddress,
    });

    // Calculate storage usage for updated response
    const prisma = getPrismaClient();
    const storageResult = await prisma.file.aggregate({
      where: { userId: updatedUser.id },
      _sum: { fileSize: true },
    });

    const storageUsed = storageResult._sum.fileSize
      ? Number(storageResult._sum.fileSize)
      : 0;

    // Return updated profile excluding sensitive fields
    res.status(200).json({
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      createdAt: updatedUser.createdAt,
      storageUsed,
    });
  } catch (error) {
    next(error);
  }
}
