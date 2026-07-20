import bcrypt from 'bcrypt';
import { getPrismaClient } from './database';
import logger from '../utils/logger';

const BCRYPT_COST = 12;

/**
 * Seeds the Super Admin account on application startup.
 *
 * Reads ADMIN_EMAIL and ADMIN_PASSWORD from environment variables.
 * If either is missing, logs a warning and returns without crashing.
 * If a super_admin record already exists, skips creation.
 * Otherwise, hashes the password with bcrypt (cost 12) and inserts a new user
 * with role 'super_admin' and status 'active'.
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6
 */
export async function seedSuperAdmin(): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    logger.warn('ADMIN_EMAIL or ADMIN_PASSWORD not set. Skipping Super Admin seeding.');
    return;
  }

  const prisma = getPrismaClient();

  // Check if a super_admin already exists
  const existingSuperAdmin = await prisma.user.findFirst({
    where: { role: 'super_admin' },
  });

  if (existingSuperAdmin) {
    logger.info('Super Admin already exists. Skipping seeding.');
    return;
  }

  // Hash the password with bcrypt cost factor 12
  const passwordHash = await bcrypt.hash(adminPassword, BCRYPT_COST);

  // Create the Super Admin record
  await prisma.user.create({
    data: {
      email: adminEmail,
      passwordHash,
      name: 'Super Admin',
      role: 'super_admin',
      status: 'active',
    },
  });

  logger.info('Super Admin account seeded successfully.');
}
