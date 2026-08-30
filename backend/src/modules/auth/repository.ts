import { prisma } from '../../lib/db';
import { RegisterDto } from './schema';
import { User, UserRole } from '@prisma/client';

export class AuthRepository {
  async findUserByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { email },
    });
  }

  async createUser(data: RegisterDto & { passwordHash: string; role?: UserRole }): Promise<User> {
    return prisma.user.create({
      data: {
        email: data.email,
        name: data.name,
        passwordHash: data.passwordHash,
        role: data.role || UserRole.BOTH,
      },
    });
  }
}
