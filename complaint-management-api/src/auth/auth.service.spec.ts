import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { EmailService } from './email.service.js';

async function createService() {
  const password = 'CorrectPassword123!';
  const passwordHash = await bcrypt.hash(password, 10);

  const user = {
    userId: 1,
    name: 'Test User',
    email: 'test@example.com',
    password: passwordHash,
    role: UserRoles.USER,
    isActive: true,
    failedLoginAttempts: 0,
    failedLoginWindowStartedAt: null as Date | null,
    lockedUntil: null as Date | null,
  };

  const queryBuilder = {
    addSelect: vi.fn().mockReturnThis(),
    leftJoinAndSelect: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    setLock: vi.fn().mockReturnThis(),
    getOne: vi.fn().mockResolvedValue(user),
  };

  const managerUpdateQueryBuilder = {
    update: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue({ affected: 1 }),
  };

  const dataSourceQueryBuilder = {
    update: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue({ affected: 1 }),

    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    distinctOn: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    getRawMany: vi.fn().mockResolvedValue([]),
  };

  const manager = {
    createQueryBuilder: vi.fn((...args: unknown[]) => {
      return args.length > 0 ? queryBuilder : managerUpdateQueryBuilder;
    }),

    save: vi.fn().mockImplementation(async (entity) => entity),

    create: vi.fn((_entity, values) => values),

    update: vi.fn().mockResolvedValue({ affected: 1 }),
  };

  const dataSource = {
    transaction: vi.fn(async (callback) => callback(manager)),
    createQueryBuilder: vi.fn().mockReturnValue(dataSourceQueryBuilder),
  } as unknown as DataSource;

  const jwtService = {
    sign: vi.fn().mockReturnValue('access-token'),
    decode: vi.fn().mockReturnValue({
      iat: 100,
      exp: 1900,
    }),
  } as unknown as JwtService;

  const configService = {
    getOrThrow: vi.fn().mockReturnValue('30'),
  } as unknown as ConfigService;

  const authService = new AuthService(
    {} as UsersService,
    jwtService,
    configService,
    dataSource,
    {} as EmailService,
  );

  return {
    authService,
    user,
    password,
    queryBuilder,
    manager,
    managerUpdateQueryBuilder,
    dataSourceQueryBuilder,
    dataSource,
    jwtService,
  };
}

function createRefreshToken(user: any) {
  return {
    user,
    sessionId: 'session-123',
    tokenHash: 'stored-token-hash',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    usedAt: null as Date | null,
    revokedAt: null as Date | null,
  };
}

describe('AuthService', () => {
  describe('login', () => {
    it('should login successfully with correct credentials', async () => {
      const { authService, password } = await createService();

      const result = await authService.login(
        {
          email: 'test@example.com',
          password,
        } as any,
        'Test Browser',
      );

      expect(result.message).toBe('Login Successful');
      expect(result.data.accessToken).toBe('access-token');
      expect(result.data.refreshToken).toBeDefined();
      expect(result.data.expiresIn).toBe(1800);
      expect(result.data.user.email).toBe('test@example.com');
    });

    it('should reject login when the email does not exist', async () => {
      const { authService, queryBuilder } = await createService();

      queryBuilder.getOne.mockResolvedValueOnce(null);

      await expect(
        authService.login(
          {
            email: 'unknown@example.com',
            password: 'CorrectPassword123!',
          } as any,
          null,
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should increment failed login attempts for an incorrect password', async () => {
      const { authService, user } = await createService();

      await expect(
        authService.login(
          {
            email: user.email,
            password: 'WrongPassword123!',
          } as any,
          null,
        ),
      ).rejects.toThrow(UnauthorizedException);

      expect(user.failedLoginAttempts).toBe(1);
      expect(user.failedLoginWindowStartedAt).toBeInstanceOf(Date);
    });

    it('should lock the account after five failed login attempts', async () => {
      const { authService, user } = await createService();

      for (let i = 0; i < 5; i++) {
        await expect(
          authService.login(
            {
              email: user.email,
              password: 'WrongPassword123!',
            } as any,
            null,
          ),
        ).rejects.toThrow(UnauthorizedException);
      }

      expect(user.failedLoginAttempts).toBe(5);
      expect(user.lockedUntil).toBeInstanceOf(Date);
      expect(user.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
    });

    it('should reject correct credentials while the account is locked', async () => {
      const { authService, user, password } = await createService();

      user.failedLoginAttempts = 5;
      user.failedLoginWindowStartedAt = new Date();
      user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);

      await expect(
        authService.login(
          {
            email: user.email,
            password,
          } as any,
          null,
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should reject login for an inactive account', async () => {
      const { authService, user, password } = await createService();

      user.isActive = false;

      await expect(
        authService.login(
          {
            email: user.email,
            password,
          } as any,
          null,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('refresh', () => {
    it('should refresh a valid refresh token', async () => {
      const { authService, user, queryBuilder } = await createService();

      const refreshToken = createRefreshToken(user);

      queryBuilder.getOne.mockResolvedValueOnce(refreshToken);

      const result = await authService.refresh(
        {
          refreshToken: 'valid-refresh-token',
        } as any,
        'Test Browser',
      );

      expect(result.message).toBe('Token refreshed successfully');
      expect(result.data.accessToken).toBe('access-token');
      expect(result.data.refreshToken).toBeDefined();
      expect(refreshToken.usedAt).toBeInstanceOf(Date);
    });

    it('should reject an invalid refresh token', async () => {
      const { authService, queryBuilder } = await createService();

      queryBuilder.getOne.mockResolvedValueOnce(null);

      await expect(
        authService.refresh(
          {
            refreshToken: 'invalid-refresh-token',
          } as any,
          null,
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should reject an expired refresh token', async () => {
      const { authService, user, queryBuilder } = await createService();

      const refreshToken = createRefreshToken(user);
      refreshToken.expiresAt = new Date(Date.now() - 1000);

      queryBuilder.getOne.mockResolvedValueOnce(refreshToken);

      await expect(
        authService.refresh(
          {
            refreshToken: 'expired-refresh-token',
          } as any,
          null,
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should revoke the session when a used refresh token is reused', async () => {
      const { authService, user, queryBuilder, manager } =
        await createService();

      const refreshToken = createRefreshToken(user);
      refreshToken.usedAt = new Date();

      queryBuilder.getOne.mockResolvedValueOnce(refreshToken);

      await expect(
        authService.refresh(
          {
            refreshToken: 'reused-refresh-token',
          } as any,
          null,
        ),
      ).rejects.toThrow(UnauthorizedException);

      expect(manager.update).toHaveBeenCalled();
    });

    it('should reject a revoked refresh token', async () => {
      const { authService, user, queryBuilder, manager } =
        await createService();

      const refreshToken = createRefreshToken(user);
      refreshToken.revokedAt = new Date();

      queryBuilder.getOne.mockResolvedValueOnce(refreshToken);

      await expect(
        authService.refresh(
          {
            refreshToken: 'revoked-refresh-token',
          } as any,
          null,
        ),
      ).rejects.toThrow(UnauthorizedException);

      expect(manager.update).toHaveBeenCalled();
    });

    it('should reject refresh when the user account is inactive', async () => {
      const { authService, user, queryBuilder } = await createService();

      user.isActive = false;

      const refreshToken = createRefreshToken(user);

      queryBuilder.getOne.mockResolvedValueOnce(refreshToken);

      await expect(
        authService.refresh(
          {
            refreshToken: 'valid-refresh-token',
          } as any,
          null,
        ),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('should revoke the matching session', async () => {
      const { authService, user, queryBuilder, managerUpdateQueryBuilder } =
        await createService();

      const refreshToken = createRefreshToken(user);

      queryBuilder.getOne.mockResolvedValueOnce(refreshToken);

      const result = await authService.logout(
        {
          refreshToken: 'valid-refresh-token',
        } as any,
        user.userId,
      );

      expect(result.message).toBe('Logout successful');

      expect(managerUpdateQueryBuilder.update).toHaveBeenCalled();
      expect(managerUpdateQueryBuilder.set).toHaveBeenCalledWith(
        expect.objectContaining({
          revokedAt: expect.any(Date),
        }),
      );
      expect(managerUpdateQueryBuilder.execute).toHaveBeenCalled();
    });

    it('should return success when the refresh token is invalid', async () => {
      const { authService, user, queryBuilder, managerUpdateQueryBuilder } =
        await createService();

      queryBuilder.getOne.mockResolvedValueOnce(null);

      const result = await authService.logout(
        {
          refreshToken: 'invalid-refresh-token',
        } as any,
        user.userId,
      );

      expect(result.message).toBe('Logout successful');
      expect(managerUpdateQueryBuilder.execute).not.toHaveBeenCalled();
    });
  });

  describe('logoutAll', () => {
    it('should revoke all active sessions belonging to the user', async () => {
      const { authService, dataSourceQueryBuilder } = await createService();

      const result = await authService.logoutAll(1);

      expect(result.message).toBe('Logged out from all devices successfully');

      expect(dataSourceQueryBuilder.update).toHaveBeenCalled();
      expect(dataSourceQueryBuilder.set).toHaveBeenCalledWith(
        expect.objectContaining({
          revokedAt: expect.any(Date),
        }),
      );

      expect(dataSourceQueryBuilder.where).toHaveBeenCalledWith(
        '"userId" = :userId',
        { userId: 1 },
      );

      expect(dataSourceQueryBuilder.andWhere).toHaveBeenCalledWith(
        '"revokedAt" IS NULL',
      );

      expect(dataSourceQueryBuilder.execute).toHaveBeenCalled();
    });
  });

  describe('getActiveSessions', () => {
    it('should return active sessions belonging to the user', async () => {
      const { authService, dataSourceQueryBuilder } = await createService();

      const sessions = [
        {
          sessionId: 'session-123',
          userAgent: 'Chrome',
          createdAt: new Date(),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      ];

      dataSourceQueryBuilder.getRawMany.mockResolvedValueOnce(sessions);

      const result = await authService.getActiveSessions(1);

      expect(result.message).toBe('Active sessions retrieved successfully');

      expect(result.data).toEqual(sessions);

      expect(dataSourceQueryBuilder.where).toHaveBeenCalledWith(
        'user.userId = :userId',
        { userId: 1 },
      );

      expect(dataSourceQueryBuilder.getRawMany).toHaveBeenCalled();
    });
  });

  describe('revokeSession', () => {
    it('should revoke a session belonging to the user', async () => {
      const { authService, dataSourceQueryBuilder } = await createService();

      const result = await authService.revokeSession(1, 'session-123');

      expect(result.message).toBe('Session revoked successfully');

      expect(dataSourceQueryBuilder.where).toHaveBeenCalledWith(
        '"userId" = :userId',
        { userId: 1 },
      );

      expect(dataSourceQueryBuilder.andWhere).toHaveBeenCalledWith(
        '"sessionId" = :sessionId',
        { sessionId: 'session-123' },
      );

      expect(dataSourceQueryBuilder.execute).toHaveBeenCalled();
    });

    it('should reject when the session does not belong to the user or is already revoked', async () => {
      const { authService, dataSourceQueryBuilder } = await createService();

      dataSourceQueryBuilder.execute.mockResolvedValueOnce({
        affected: 0,
      });

      await expect(
        authService.revokeSession(1, 'another-users-session'),
      ).rejects.toThrow(UnauthorizedException);

      expect(dataSourceQueryBuilder.where).toHaveBeenCalledWith(
        '"userId" = :userId',
        { userId: 1 },
      );

      expect(dataSourceQueryBuilder.andWhere).toHaveBeenCalledWith(
        '"sessionId" = :sessionId',
        { sessionId: 'another-users-session' },
      );
    });
  });
});
