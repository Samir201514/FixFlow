import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { RegisterDto } from './dto/register.dto.js';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service.js';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { DataSource, EntityManager } from 'typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { User } from '../users/entities/user.entity.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  async register(dto: RegisterDto) {
    return this.usersService.createUser({
      ...dto,
      role: UserRoles.USER,
    });
  }

  async login(dto: LoginDto, userAgent: string | null) {
    const user = await this.usersService.findByEmail(dto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Your account is deactivated');
    }

    const accessToken = this.jwtService.sign({
      sub: user.userId,
      email: user.email,
    });

    const tokenPayload = this.jwtService.decode(accessToken) as {
      iat: number;
      exp: number;
    } | null;

    if (
      !tokenPayload ||
      typeof tokenPayload.iat !== 'number' ||
      typeof tokenPayload.exp !== 'number'
    ) {
      throw new UnauthorizedException('Unable to generate access token');
    }

    const sessionId = randomUUID();
    const refreshToken = await this.dataSource.transaction((manager) =>
      this.createRefreshToken(user, sessionId, userAgent, manager),
    );

    return {
      message: 'Login Successful',
      data: {
        accessToken,
        refreshToken,
        expiresIn: tokenPayload.exp - tokenPayload.iat,
        user: {
          userId: user.userId,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    };
  }

  async profile(id: number) {
    return this.usersService.findById(id);
  }

  // RefreshToken & Sessions Methods
  private generateRefreshToken(): string {
    return randomBytes(64).toString('hex');
  }

  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async createRefreshToken(
    user: User,
    sessionId: string,
    userAgent: string | null,
    manager: EntityManager,
  ): Promise<string> {
    const refreshToken = this.generateRefreshToken();
    const tokenHash = this.hashRefreshToken(refreshToken);

    const expiresAt = new Date(
      Date.now() +
        Number(
          this.configService.getOrThrow<string>('REFRESH_TOKEN_TTL_DAYS'),
        ) *
          24 *
          60 *
          60 *
          1000,
    );

    const createRefToken = manager.create(RefreshToken, {
      user,
      sessionId,
      tokenHash,
      expiresAt,
      userAgent,
    });

    await manager.save(createRefToken);

    return refreshToken;
  }

  async refresh(dto: RefreshTokenDto, userAgent: string | null) {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);
    const now = new Date();

    const result = await this.dataSource.transaction(async (manager) => {
      const existingToken = await manager
        .createQueryBuilder(RefreshToken, 'refresh_token')
        .leftJoinAndSelect('refresh_token.user', 'user')
        .where('refresh_token.tokenHash = :tokenHash', { tokenHash })
        .setLock('pessimistic_write', undefined, ['refresh_token'])
        .getOne();

      if (!existingToken) {
        return { error: 'INVALID' as const };
      }

      if (existingToken.usedAt || existingToken.revokedAt) {
        await manager.update(
          RefreshToken,
          { sessionId: existingToken.sessionId },
          { revokedAt: now },
        );

        return { error: 'REUSED' as const };
      }

      if (existingToken.expiresAt <= now) {
        return { error: 'EXPIRED' as const };
      }

      if (!existingToken.user.isActive) {
        return { error: 'INACTIVE' as const };
      }

      existingToken.usedAt = now;
      await manager.save(existingToken);

      const newRefreshToken = await this.createRefreshToken(
        existingToken.user,
        existingToken.sessionId,
        userAgent,
        manager,
      );

      return {
        user: existingToken.user,
        refreshToken: newRefreshToken,
      };
    });

    if (result.error) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const accessToken = this.jwtService.sign({
      sub: result.user.userId,
      email: result.user.email,
    });

    const tokenPayload = this.jwtService.decode(accessToken) as {
      iat: number;
      exp: number;
    };

    return {
      message: 'Token refreshed successfully',
      data: {
        accessToken,
        refreshToken: result.refreshToken,
        expiresIn: tokenPayload.exp - tokenPayload.iat,
      },
    };
  }

  async logout(dto: RefreshTokenDto, userId: number) {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);

    await this.dataSource.transaction(async (manager) => {
      const existingToken = await manager
        .createQueryBuilder(RefreshToken, 'refresh_token')
        .innerJoin('refresh_token.user', 'user')
        .where('refresh_token.tokenHash = :tokenHash', { tokenHash })
        .andWhere('user.userId = :userId', { userId })
        .setLock('pessimistic_write', undefined, ['refresh_token'])
        .getOne();

      if (!existingToken) {
        return;
      }

      await manager
        .createQueryBuilder()
        .update(RefreshToken)
        .set({ revokedAt: new Date() })
        .where('sessionId = :sessionId', {
          sessionId: existingToken.sessionId,
        })
        .andWhere('revokedAt IS NULL')
        .execute();
    });

    return {
      message: 'Logout successful',
    };
  }

  async logoutAll(userId: number) {
    const now = new Date();

    await this.dataSource
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: now })
      .where('"userId" = :userId', { userId })
      .andWhere('"revokedAt" IS NULL')
      .execute();

    return {
      message: 'Logged out from all devices successfully',
    };
  }

  async getActiveSessions(userId: number) {
    const sessions = await this.dataSource
      .createQueryBuilder()
      .select('refresh_token.sessionId', 'sessionId')
      .addSelect('refresh_token.userAgent', 'userAgent')
      .addSelect('refresh_token.createdAt', 'createdAt')
      .addSelect('refresh_token.expiresAt', 'expiresAt')
      .from(RefreshToken, 'refresh_token')
      .innerJoin('refresh_token.user', 'user')
      .distinctOn(['refresh_token.sessionId'])
      .where('user.userId = :userId', { userId })
      .andWhere('refresh_token.usedAt IS NULL')
      .andWhere('refresh_token.revokedAt IS NULL')
      .andWhere('refresh_token.expiresAt > :now', { now: new Date() })
      .orderBy('refresh_token.sessionId', 'ASC')
      .addOrderBy('refresh_token.createdAt', 'DESC')
      .getRawMany();

    return {
      message: 'Active sessions retrieved successfully',
      data: sessions,
    };
  }

  async revokeSession(userId: number, sessionId: string) {
    const result = await this.dataSource
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: new Date() })
      .where('"userId" = :userId', { userId })
      .andWhere('"sessionId" = :sessionId', { sessionId })
      .andWhere('"revokedAt" IS NULL')
      .execute();

    if (result.affected === 0) {
      throw new UnauthorizedException('Session not found or already revoked');
    }

    return {
      message: 'Session revoked successfully',
    };
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    await this.dataSource.transaction(async (manager) => {
      const user = await manager
        .createQueryBuilder(User, 'user')
        .addSelect('user.password')
        .where('user.userId = :userId', { userId })
        .setLock('pessimistic_write')
        .getOne();

      if (!user) {
        throw new UnauthorizedException('User account not found');
      }

      if (!user.isActive) {
        throw new ForbiddenException('Your account is deactivated');
      }

      const isCurrentPasswordValid = await bcrypt.compare(
        dto.currentPassword,
        user.password,
      );

      if (!isCurrentPasswordValid) {
        throw new UnauthorizedException('Current password is incorrect');
      }

      const isSamePassword = await bcrypt.compare(
        dto.newPassword,
        user.password,
      );

      if (isSamePassword) {
        throw new BadRequestException(
          'New password must be different from current password',
        );
      }

      const hashedPassword = await bcrypt.hash(
        dto.newPassword,
        this.configService.getOrThrow<number>('BCRYPT_ROUNDS'),
      );

      await manager.update(User, { userId }, { password: hashedPassword });

      // Revoke all refresh-token sessions.
      await manager
        .createQueryBuilder()
        .update(RefreshToken)
        .set({ revokedAt: new Date() })
        .where('"userId" = :userId', { userId })
        .andWhere('"revokedAt" IS NULL')
        .execute();
    });

    return null;
  }
}
