/**
 * Zod validation schemas for user profile endpoints.
 *
 * Requirements: 6.4
 */
import { z } from 'zod';

/**
 * Schema for updating user profile.
 * Only the name field is updatable.
 */
export const updateProfileSchema = z.object({
  name: z.string()
    .min(1, 'Name is required')
    .max(100, 'Name must not exceed 100 characters'),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
