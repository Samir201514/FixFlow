import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { createHash, createHmac } from 'crypto';
import { describe, expect, it, vi } from 'vitest';
import { AuditService } from '../audit/audit.service.js';
import { AuditCategory } from '../common/enums/audit-category.enum.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import { User } from '../users/entities/user.entity.js';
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
    deletedAt: null as Date | null,
    failedLoginAttempts: 0,
    failedLoginWindowStartedAt: null as Date | null,
    lockedUntil: null as Date | null,
  };

  const queryBuilder = {
    addSelect: vi.fn().mockReturnThis(),
    leftJoinAndSelect: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    innerJoinAndSelect: vi.fn().mockReturnThis(),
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

  const dataSourceMock = {
    transaction: vi.fn(async (callback) => callback(manager)),
    createQueryBuilder: vi.fn().mockReturnValue(dataSourceQueryBuilder),
  };
  const dataSource = dataSourceMock as unknown as DataSource;

  const jwtService = {
    sign: vi.fn().mockReturnValue('access-token'),
    decode: vi.fn().mockReturnValue({
      iat: 100,
      exp: 1900,
    }),
  } as unknown as JwtService;

  const configServiceMock = {
    getOrThrow: vi.fn().mockReturnValue('30'),
  };
  const configService = configServiceMock as unknown as ConfigService;

  const usersServiceMock = {
    findByEmail: vi.fn().mockResolvedValue(user),
  };
  const usersService = usersServiceMock as unknown as UsersService;

  const emailServiceMock = {
    sendPasswordResetOtp: vi.fn().mockResolvedValue(undefined),
    sendAccountReactivationOtp: vi.fn().mockResolvedValue(undefined),
  };
  const emailService = emailServiceMock as unknown as EmailService;

  const auditServiceMock = {
    recordSafe: vi.fn().mockResolvedValue(undefined),
  };
  const auditService = auditServiceMock as unknown as AuditService;

  const authService = new AuthService(
    usersService,
    jwtService,
    configService,
    dataSource,
    emailService,
    auditService,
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
    dataSourceMock,
    jwtService,
    configServiceMock,
    usersService,
    usersServiceMock,
    emailService,
    emailServiceMock,
    auditService,
    auditServiceMock,
  };
}

function createStoredOtp(
  otp: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    userId: 1,
    otpHash: createHmac('sha256', '30').update(otp).digest('hex'),
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    resendAvailableAt: new Date(Date.now() + 120 * 1000),
    attempts: 0,
    usedAt: null as Date | null,
    ...overrides,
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

    it('rejects refresh-token use after the user account is deactivated', async () => {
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

  describe('account reactivation', () => {
    it.each([UserRoles.USER, UserRoles.STAFF])(
      'reactivates an inactive %s account after a valid email OTP',
      async (role) => {
        const {
          authService,
          user,
          queryBuilder,
          manager,
          managerUpdateQueryBuilder,
          auditServiceMock,
        } = await createService();
        const otp = '12345';
        user.role = role;
        user.isActive = false;
        const storedOtp = createStoredOtp(otp);
        queryBuilder.getOne
          .mockResolvedValueOnce(user)
          .mockResolvedValueOnce(storedOtp);

        const result = await authService.reactivateAccountWithOtp({
          email: user.email,
          otp,
        });

        expect(result.data).toEqual({ userId: user.userId, isActive: true });
        expect(user.isActive).toBe(true);
        expect(storedOtp.usedAt).toBeInstanceOf(Date);
        expect(manager.save).toHaveBeenCalledWith(User, user);
        expect(managerUpdateQueryBuilder.set).toHaveBeenCalledWith({
          revokedAt: expect.any(Date),
        });
        expect(auditServiceMock.recordSafe).toHaveBeenCalledWith(
          expect.objectContaining({
            category: AuditCategory.AUTH,
            action: 'ACCOUNT_REACTIVATED',
            actorId: user.userId,
            actorRole: role,
            targetType: 'User',
            targetId: user.userId,
            metadata: { oldIsActive: false, newIsActive: true },
          }),
        );
      },
    );

    it('requests a reactivation OTP only for an inactive eligible account', async () => {
      const { authService, user, queryBuilder, emailServiceMock } =
        await createService();
      user.isActive = false;
      queryBuilder.getOne
        .mockResolvedValueOnce(user)
        .mockResolvedValueOnce(null);

      const result = await authService.requestAccountReactivation({
        email: user.email,
      });

      expect(result.message).toContain('If an inactive account exists');
      expect(
        emailServiceMock.sendAccountReactivationOtp,
      ).toHaveBeenCalledWith(user.email, expect.stringMatching(/^\d{5}$/));
    });

    it('keeps the reactivation response generic when OTP delivery fails', async () => {
      const {
        authService,
        user,
        queryBuilder,
        emailServiceMock,
        dataSourceQueryBuilder,
      } = await createService();
      user.isActive = false;
      queryBuilder.getOne
        .mockResolvedValueOnce(user)
        .mockResolvedValueOnce(null);
      emailServiceMock.sendAccountReactivationOtp.mockRejectedValueOnce(
        new Error('SMTP delivery failed'),
      );

      const result = await authService.requestAccountReactivation({
        email: user.email,
      });

      expect(result.message).toContain('If an inactive account exists');
      expect(
        emailServiceMock.sendAccountReactivationOtp,
      ).toHaveBeenCalledOnce();
      expect(dataSourceQueryBuilder.execute).toHaveBeenCalledOnce();
    });

    it('returns a generic response and sends no OTP for active accounts', async () => {
      const { authService, user, emailServiceMock, dataSourceMock } =
        await createService();

      await authService.requestAccountReactivation({ email: user.email });

      expect(
        emailServiceMock.sendAccountReactivationOtp,
      ).not.toHaveBeenCalled();
      expect(dataSourceMock.transaction).not.toHaveBeenCalled();
    });

    it('does not reactivate an account for an unknown email', async () => {
      const { authService, usersServiceMock, dataSourceMock } =
        await createService();
      usersServiceMock.findByEmail.mockResolvedValueOnce(null);

      await expect(
        authService.reactivateAccountWithOtp({
          email: 'unknown@example.com',
          otp: '12345',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(dataSourceMock.transaction).not.toHaveBeenCalled();
    });

    it('does not reactivate an account with an invalid OTP', async () => {
      const { authService, user, queryBuilder, auditServiceMock } =
        await createService();
      user.isActive = false;
      const storedOtp = createStoredOtp('12345');
      queryBuilder.getOne
        .mockResolvedValueOnce(user)
        .mockResolvedValueOnce(storedOtp);

      await expect(
        authService.reactivateAccountWithOtp({
          email: user.email,
          otp: '00000',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(storedOtp.attempts).toBe(1);
      expect(user.isActive).toBe(false);
      expect(auditServiceMock.recordSafe).not.toHaveBeenCalled();
    });

    it('rejects an expired or already-used reactivation OTP', async () => {
      for (const overrides of [
        { expiresAt: new Date(Date.now() - 1000) },
        { usedAt: new Date() },
      ]) {
        const { authService, user, queryBuilder } = await createService();
        user.isActive = false;
        queryBuilder.getOne
          .mockResolvedValueOnce(user)
          .mockResolvedValueOnce(createStoredOtp('12345', overrides));

        await expect(
          authService.reactivateAccountWithOtp({
            email: user.email,
            otp: '12345',
          }),
        ).rejects.toThrow(BadRequestException);

        expect(user.isActive).toBe(false);
      }
    });

    it('does not allow ADMIN or soft-deleted accounts to self-reactivate', async () => {
      const { authService, user, emailServiceMock } = await createService();
      user.role = UserRoles.ADMIN;
      user.isActive = false;

      await expect(
        authService.reactivateAccountWithOtp({
          email: user.email,
          otp: '12345',
        }),
      ).rejects.toThrow(BadRequestException);

      user.role = UserRoles.USER;
      user.deletedAt = new Date();

      await expect(
        authService.reactivateAccountWithOtp({
          email: user.email,
          otp: '12345',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(
        emailServiceMock.sendAccountReactivationOtp,
      ).not.toHaveBeenCalled();
    });
  });

  describe('password reset OTP regression', () => {
    it('continues sending password reset OTPs to active accounts', async () => {
      const { authService, user, queryBuilder, emailServiceMock } =
        await createService();
      queryBuilder.getOne
        .mockResolvedValueOnce(user)
        .mockResolvedValueOnce(null);

      const result = await authService.forgotPassword({ email: user.email });

      expect(result.message).toContain('If an account exists');
      expect(emailServiceMock.sendPasswordResetOtp).toHaveBeenCalledWith(
        user.email,
        expect.stringMatching(/^\d{5}$/),
      );
    });

    it('does not invalidate a replacement OTP when an older email delivery fails', async () => {
      const {
        authService,
        user,
        queryBuilder,
        manager,
        dataSourceQueryBuilder,
        emailServiceMock,
      } = await createService();
      const otpRecord = createStoredOtp('00000');
      let otpAExpiresAt: Date;
      let rejectOtpA!: (reason: Error) => void;
      let markOtpAEmailStarted!: () => void;
      const otpAEmailStarted = new Promise<void>((resolve) => {
        markOtpAEmailStarted = resolve;
      });

      queryBuilder.getOne
        .mockResolvedValueOnce(user)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(user)
        .mockResolvedValueOnce(otpRecord);
      manager.create.mockImplementationOnce(
        (_entity: unknown, values: object) => Object.assign(otpRecord, values),
      );
      emailServiceMock.sendPasswordResetOtp.mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectOtpA = reject;
            markOtpAEmailStarted();
          }),
      );

      const otpARequest = authService.forgotPassword({ email: user.email });
      await otpAEmailStarted;

      otpAExpiresAt = otpRecord.expiresAt;
      const otpA = String(
        emailServiceMock.sendPasswordResetOtp.mock.calls[0]?.[1],
      );
      otpRecord.resendAvailableAt = new Date(Date.now() - 1);
      await authService.forgotPassword({ email: user.email });
      const otpB = String(
        emailServiceMock.sendPasswordResetOtp.mock.calls[1]?.[1],
      );

      rejectOtpA(new Error('OTP A email delivery failed'));
      await expect(otpARequest).rejects.toThrow(ServiceUnavailableException);

      expect(otpRecord.otpHash).toBe(
        createHmac('sha256', '30').update(otpB).digest('hex'),
      );
      expect(otpRecord.usedAt).toBeNull();
      expect(otpRecord.resendAvailableAt.getTime()).toBeGreaterThan(
        Date.now(),
      );
      expect(dataSourceQueryBuilder.andWhere).toHaveBeenCalledWith(
        '"otpHash" = :otpHash',
        {
          otpHash: createHmac('sha256', '30').update(otpA).digest('hex'),
        },
      );
      expect(dataSourceQueryBuilder.andWhere).toHaveBeenCalledWith(
        '"expiresAt" = :expiresAt',
        { expiresAt: otpAExpiresAt },
      );
    });
  });

  describe('password reset', () => {
    const resetToken = 'a'.repeat(64);
    const resetPasswordDto = {
      resetToken,
      newPassword: 'NewPassword123!',
      confirmNewPassword: 'NewPassword123!',
    };

    it('rejects a reset token associated with a soft-deleted user', async () => {
      const { authService, user, queryBuilder, manager } = await createService();
      user.deletedAt = new Date();
      const storedResetToken = {
        user,
        tokenHash: createHash('sha256').update(resetToken).digest('hex'),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        usedAt: null as Date | null,
      };
      queryBuilder.getOne.mockResolvedValueOnce(storedResetToken);

      await expect(
        authService.resetPassword(resetPasswordDto),
      ).rejects.toThrow(BadRequestException);

      expect(manager.update).not.toHaveBeenCalled();
      expect(storedResetToken.usedAt).toBeNull();
    });

    it('resets an active user password using a valid reset token', async () => {
      const {
        authService,
        user,
        queryBuilder,
        manager,
        managerUpdateQueryBuilder,
        configServiceMock,
      } = await createService();
      configServiceMock.getOrThrow.mockReturnValueOnce(10);
      const storedResetToken = {
        user,
        tokenHash: createHash('sha256').update(resetToken).digest('hex'),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        usedAt: null as Date | null,
      };
      queryBuilder.getOne.mockResolvedValueOnce(storedResetToken);

      const result = await authService.resetPassword(resetPasswordDto);

      expect(result.message).toContain('Password reset successful');
      expect(manager.update).toHaveBeenCalledWith(
        User,
        { userId: user.userId },
        { password: expect.any(String) },
      );
      expect(storedResetToken.usedAt).toBeInstanceOf(Date);
      expect(managerUpdateQueryBuilder.set).toHaveBeenCalledWith({
        revokedAt: expect.any(Date),
      });
    });
  });
});
