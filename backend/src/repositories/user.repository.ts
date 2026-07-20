import { User } from '@prisma/client';
import { getPrismaClient } from '../config/database';

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  name: string;
}

export interface UpdateProfileInput {
  name?: string;
}

export class UserRepository {
  private get prisma() {
    return getPrismaClient();
  }

  /**
   * Create a new user record in the database.
   */
  async create(input: CreateUserInput): Promise<User> {
    return this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash: input.passwordHash,
        name: input.name,
      },
    });
  }

  /**
   * Find a user by their email address.
   * Returns null if no user exists with that email.
   */
  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  /**
   * Find a user by their unique ID.
   * Returns null if no user exists with that ID.
   */
  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  /**
   * Update a user's password hash.
   */
  async updatePassword(id: string, passwordHash: string): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: { passwordHash },
    });
  }

  /**
   * Update a user's profile fields (e.g., name).
   */
  async updateProfile(id: string, input: UpdateProfileInput): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: input,
    });
  }
}
