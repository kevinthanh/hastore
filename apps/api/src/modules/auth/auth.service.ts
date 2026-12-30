import type { PrismaDb } from '../../database/prisma.js';
import { hashPassword, verifyPassword } from './password.js';
import { createPasswordResetExpiry, createPasswordResetToken, hashPasswordResetToken } from './reset-token.js';
import type { AuthUser } from './auth.types.js';

// Bảng User chỉ dành cho người quản trị. Tài khoản có role khác không được đăng nhập hay gọi API quản trị.
const ADMIN_ROLE = 'admin';

export class AuthService {
  constructor(private readonly prisma: PrismaDb) {}

  async validateCredentials(identifier: string, password: string): Promise<AuthUser | null> {
    const user = await this.findActiveUserByIdentifier(identifier);

    if (!user) {
      return null;
    }

    const passwordMatches = await verifyPassword(password, user.passwordHash);

    if (!passwordMatches) {
      return null;
    }

    await this.prisma.user.update({
      where: {
        id: user.id,
      },
      data: {
        lastLoginAt: new Date(),
      },
    });

    return mapAuthUser(user);
  }

  async getActiveUserById(userId: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user || user.status !== 'active' || user.role !== ADMIN_ROLE) {
      return null;
    }

    return mapAuthUser(user);
  }

  async createPasswordReset(identifier: string): Promise<{ resetToken?: string; expiresAt?: Date }> {
    const user = await this.findActiveUserByIdentifier(identifier);

    if (!user) {
      return {};
    }

    const resetToken = createPasswordResetToken();
    const expiresAt = createPasswordResetExpiry();

    await this.prisma.$transaction([
      this.prisma.passwordResetToken.updateMany({
        where: {
          userId: user.id,
          usedAt: null,
        },
        data: {
          usedAt: new Date(),
        },
      }),
      this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashPasswordResetToken(resetToken),
          expiresAt,
        },
      }),
    ]);

    return {
      resetToken,
      expiresAt,
    };
  }

  async resetPassword(token: string, password: string): Promise<boolean> {
    const tokenHash = hashPasswordResetToken(token);
    const resetToken = await this.prisma.passwordResetToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: {
          gt: new Date(),
        },
      },
      include: {
        user: true,
      },
    });

    if (!resetToken || resetToken.user.status !== 'active') {
      return false;
    }

    const passwordHash = await hashPassword(password);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: {
          id: resetToken.userId,
        },
        data: {
          passwordHash,
        },
      }),
      this.prisma.passwordResetToken.update({
        where: {
          id: resetToken.id,
        },
        data: {
          usedAt: new Date(),
        },
      }),
    ]);

    return true;
  }

  async isAccessTokenRevoked(tokenId: string): Promise<boolean> {
    const revokedToken = await this.prisma.revokedAccessToken.findUnique({
      where: {
        tokenId,
      },
      select: {
        id: true,
      },
    });

    return Boolean(revokedToken);
  }

  async revokeAccessToken(input: { tokenId: string; userId: string; expiresAt: Date }): Promise<void> {
    await this.prisma.revokedAccessToken.upsert({
      where: {
        tokenId: input.tokenId,
      },
      update: {
        userId: input.userId,
        expiresAt: input.expiresAt,
        revokedAt: new Date(),
      },
      create: {
        tokenId: input.tokenId,
        userId: input.userId,
        expiresAt: input.expiresAt,
      },
    });

    await this.prisma.revokedAccessToken.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });
  }

  private async findActiveUserByIdentifier(identifier: string) {
    const normalizedIdentifier = normalizeIdentifier(identifier);
    const normalizedPhone = normalizePhone(identifier);

    return this.prisma.user.findFirst({
      where: {
        status: 'active',
        role: ADMIN_ROLE,
        OR: [
          { email: normalizedIdentifier },
          { username: normalizedIdentifier },
          ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
        ],
      },
    });
  }
}

function normalizeIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}

function normalizePhone(identifier: string): string | null {
  const digits = identifier.replace(/\D/g, '');
  return digits.length >= 8 ? digits : null;
}

function mapAuthUser(user: {
  id: string;
  email: string;
  username: string | null;
  phone: string | null;
  name: string;
  role: string;
}): AuthUser {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    phone: user.phone,
    name: user.name,
    role: user.role,
  };
}
