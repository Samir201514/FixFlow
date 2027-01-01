import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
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
import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'crypto';
import { User } from '../users/entities/user.entity.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { EmailService } from './email.service.js';
import { PasswordResetOtp } from './entities/password-reset-otp.entity.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { VerifyResetOtpDto } from './dto/verify-reset-otp.dto.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditCategory } from '../common/enums/audit-category.enum.js';

const OTP_LIFETIME_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 120 * 1000;
const OTP_MAX_ATTEMPTS = 5;

type OtpIssuePurpose = 'PASSWORD_RESET' | 'ACCOUNT_REACTIVATION';

type OtpIssueResult =
  | {
      status: 'CREATED';
      otp: string;
      otpHash: string;
      expiresAt: Date;
      userEmail: string;
    }
  | { status: 'NOT_AVAILABLE' | 'COOLDOWN' };

type OtpVerificationResult =
  | { status: 'VALID'; resetOtp: PasswordResetOtp }
  | { status: 'INVALID' | 'EXPIRED' | 'ATTEMPTS_EXCEEDED' }
  | { status: 'INVALID_OTP'; attemptsRemaining: number };

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    private readonly emailService: EmailService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async register(dto: RegisterDto) {
    const result = await this.usersService.createUser({
      name: dto.name,
      email: dto.email,
      password: dto.password,
      phone: dto.phone,
      role: UserRoles.USER,
    });
    await this.auditService?.recordSafe({
      category: AuditCategory.AUTH,
      action: 'USER_REGISTERED',
      actorId: result.data.userId,
      actorRole: result.data.role,
      targetType: 'User',
      targetId: result.data.userId,
    });
    return result;
  }

  async login(dto: LoginDto, userAgent: string | null) {
    const result = await this.dataSource.transaction(async (manager) => {
      const user = await manager
        .createQueryBuilder(User, 'user')
        .addSelect('user.password')
        .where('user.email = :email', {
          email: dto.email.trim().toLowerCase(),
        })
        .setLock('pessimistic_write')
        .getOne();

      if (!user) {
        return { status: 'INVALID' as const };
      }

      const now = new Date();

      if (user.lockedUntil && user.lockedUntil > now) {
        return { status: 'INVALID' as const };
      }

      const isPasswordValid = await bcrypt.compare(dto.password, user.password);

      if (!isPasswordValid) {
        const windowExpired =
          !user.failedLoginWindowStartedAt ||
          now.getTime() - user.failedLoginWindowStartedAt.getTime() >
            15 * 60 * 1000;

        if (windowExpired) {
          user.failedLoginAttempts = 1;
          user.failedLoginWindowStartedAt = now;
        } else {
          user.failedLoginAttempts += 1;
        }

        if (user.failedLoginAttempts >= 5) {
          user.lockedUntil = new Date(now.getTime() + 15 * 60 * 1000);
        }

        await manager.save(user);

        return { status: 'INVALID' as const };
      }

      if (!user.isActive) {
        return { status: 'INACTIVE' as const };
      }

      user.failedLoginAttempts = 0;
      user.failedLoginWindowStartedAt = null;
      user.lockedUntil = null;

      await manager.save(user);

      return {
        status: 'SUCCESS' as const,
        user,
      };
    });

    if (result.status === 'INVALID') {
      await this.auditService?.recordSafe({
        category: AuditCategory.AUTH,
        action: 'USER_LOGIN_FAILED',
        targetType: 'User',
        metadata: { email: dto.email.trim().toLowerCase() },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (result.status === 'INACTIVE') {
      await this.auditService?.recordSafe({
        category: AuditCategory.AUTH,
        action: 'USER_LOGIN_BLOCKED_INACTIVE',
        targetType: 'User',
        metadata: { email: dto.email.trim().toLowerCase() },
      });
      throw new ForbiddenException('Your account is deactivated');
    }

    const user = result.user;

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

    await this.auditService?.recordSafe({
      category: AuditCategory.AUTH,
      action: 'USER_LOGIN',
      actorId: user.userId,
      actorRole: user.role,
      targetType: 'User',
      targetId: user.userId,
      metadata: { sessionId },
    });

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

    await this.auditService?.recordSafe({
      category: AuditCategory.AUTH,
      action: 'USER_LOGOUT',
      actorId: userId,
      targetType: 'User',
      targetId: userId,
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

    await this.auditService?.recordSafe({
      category: AuditCategory.AUTH,
      action: 'USER_LOGOUT_ALL',
      actorId: userId,
      targetType: 'User',
      targetId: userId,
    });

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

    await this.auditService?.recordSafe({
      category: AuditCategory.AUTH,
      action: 'SESSION_REVOKED',
      actorId: userId,
      targetType: 'User',
      targetId: userId,
      metadata: { sessionId },
    });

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

    await this.auditService?.recordSafe({
      category: AuditCategory.AUTH,
      action: 'PASSWORD_CHANGED',
      actorId: userId,
      targetType: 'User',
      targetId: userId,
    });

    return { message: 'Your Password Has Changed Successfully.' };
  }

  private generatePasswordResetOtp(): string {
    return randomInt(0, 100000).toString().padStart(5, '0');
  }

  private hashPasswordResetOtp(otp: string): string {
    const secret = this.configService.getOrThrow<string>('OTP_HASH_SECRET');
    return createHmac('sha256', secret).update(otp).digest('hex');
  }

  private hashPasswordResetToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private isOtpHashValid(otp: string, storedHash: string): boolean {
    const suppliedHash = Buffer.from(this.hashPasswordResetOtp(otp), 'hex');
    const expectedHash = Buffer.from(storedHash, 'hex');

    return (
      suppliedHash.length === expectedHash.length &&
      timingSafeEqual(suppliedHash, expectedHash)
    );
  }

  private isEligibleForSelfReactivation(user: User | null): user is User {
    return Boolean(
      user &&
        !user.isActive &&
        !user.deletedAt &&
        (user.role === UserRoles.USER || user.role === UserRoles.STAFF),
    );
  }

  private async issueOneTimeCode(
    userId: number,
    purpose: OtpIssuePurpose,
  ): Promise<OtpIssueResult> {
    const now = new Date();

    return this.dataSource.transaction(async (manager) => {
      const lockedUser = await manager
        .createQueryBuilder(User, 'user')
        .where('user.userId = :userId', { userId })
        .andWhere('user.deletedAt IS NULL')
        .setLock('pessimistic_write')
        .getOne();

      const eligible =
        purpose === 'ACCOUNT_REACTIVATION'
          ? this.isEligibleForSelfReactivation(lockedUser)
          : Boolean(lockedUser?.isActive);

      if (!lockedUser || !eligible) {
        return { status: 'NOT_AVAILABLE' as const };
      }

      let resetOtp = await manager
        .createQueryBuilder(PasswordResetOtp, 'reset_otp')
        .where('reset_otp.userId = :userId', {
          userId: lockedUser.userId,
        })
        .setLock('pessimistic_write')
        .getOne();

      if (resetOtp && resetOtp.resendAvailableAt > now) {
        return { status: 'COOLDOWN' as const };
      }

      const otp = this.generatePasswordResetOtp();
      const otpHash = this.hashPasswordResetOtp(otp);
      const expiresAt = new Date(now.getTime() + OTP_LIFETIME_MS);
      const resendAvailableAt = new Date(
        now.getTime() + OTP_RESEND_COOLDOWN_MS,
      );

      if (!resetOtp) {
        resetOtp = manager.create(PasswordResetOtp, {
          userId: lockedUser.userId,
          otpHash,
          expiresAt,
          resendAvailableAt,
          attempts: 0,
          usedAt: null,
        });
      } else {
        resetOtp.otpHash = otpHash;
        resetOtp.expiresAt = expiresAt;
        resetOtp.resendAvailableAt = resendAvailableAt;
        resetOtp.attempts = 0;
        resetOtp.usedAt = null;
      }

      await manager.save(PasswordResetOtp, resetOtp);

      return {
        status: 'CREATED' as const,
        otp,
        otpHash,
        expiresAt,
        userEmail: lockedUser.email,
      };
    });
  }

  private async invalidateOneTimeCode(
    userId: number,
    otpHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.dataSource
      .createQueryBuilder()
      .update(PasswordResetOtp)
      .set({
        usedAt: new Date(),
        resendAvailableAt: new Date(),
      })
      .where('"userId" = :userId', { userId })
      .andWhere('"otpHash" = :otpHash', { otpHash })
      .andWhere('"expiresAt" = :expiresAt', { expiresAt })
      .andWhere('"usedAt" IS NULL')
      .execute();
  }

  private async sendOneTimeCode(
    userId: number,
    result: Extract<OtpIssueResult, { status: 'CREATED' }>,
    purpose: OtpIssuePurpose,
  ): Promise<void> {
    try {
      if (purpose === 'PASSWORD_RESET') {
        await this.emailService.sendPasswordResetOtp(
          result.userEmail,
          result.otp,
        );
      } else {
        await this.emailService.sendAccountReactivationOtp(
          result.userEmail,
          result.otp,
        );
      }
    } catch {
      await this.invalidateOneTimeCode(
        userId,
        result.otpHash,
        result.expiresAt,
      );

      throw new ServiceUnavailableException(
        purpose === 'PASSWORD_RESET'
          ? 'Unable to send password reset email. Please try again later.'
          : 'Unable to send account reactivation email. Please try again later.',
      );
    }
  }

  private async verifyOneTimeCode(
    manager: EntityManager,
    userId: number,
    suppliedOtp: string,
    now: Date,
  ): Promise<OtpVerificationResult> {
    const resetOtp = await manager
      .createQueryBuilder(PasswordResetOtp, 'reset_otp')
      .where('reset_otp.userId = :userId', { userId })
      .setLock('pessimistic_write')
      .getOne();

    if (!resetOtp || resetOtp.usedAt) {
      return { status: 'INVALID' };
    }

    if (resetOtp.expiresAt <= now) {
      resetOtp.usedAt = now;
      await manager.save(PasswordResetOtp, resetOtp);

      return { status: 'EXPIRED' };
    }

    if (resetOtp.attempts >= OTP_MAX_ATTEMPTS) {
      resetOtp.usedAt = now;
      await manager.save(PasswordResetOtp, resetOtp);

      return { status: 'ATTEMPTS_EXCEEDED' };
    }

    if (!this.isOtpHashValid(suppliedOtp, resetOtp.otpHash)) {
      resetOtp.attempts += 1;

      if (resetOtp.attempts >= OTP_MAX_ATTEMPTS) {
        resetOtp.usedAt = now;
      }

      await manager.save(PasswordResetOtp, resetOtp);

      return {
        status: 'INVALID_OTP',
        attemptsRemaining: OTP_MAX_ATTEMPTS - resetOtp.attempts,
      };
    }

    return { status: 'VALID', resetOtp };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(email);

    const genericResponse = {
      message:
        'If an account exists with this email, password reset instructions will be sent.',
    };

    if (!user || !user.isActive || user.deletedAt) {
      return genericResponse;
    }

    const result = await this.issueOneTimeCode(user.userId, 'PASSWORD_RESET');
    if (result.status === 'CREATED') {
      await this.sendOneTimeCode(user.userId, result, 'PASSWORD_RESET');
    }

    return genericResponse;
  }

  async requestAccountReactivation(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(email);
    const genericResponse = {
      message:
        'If an inactive account exists with this email, account reactivation instructions will be sent.',
    };

    if (!this.isEligibleForSelfReactivation(user)) {
      return genericResponse;
    }

    const result = await this.issueOneTimeCode(
      user.userId,
      'ACCOUNT_REACTIVATION',
    );
    if (result.status === 'CREATED') {
      try {
        await this.sendOneTimeCode(
          user.userId,
          result,
          'ACCOUNT_REACTIVATION',
        );
      } catch (error) {
        this.logger.warn(
          'Account reactivation OTP processing failed; response remains generic',
          error instanceof Error ? error.name : 'Unknown error',
        );
      }
    }

    return genericResponse;
  }

  async reactivateAccountWithOtp(dto: VerifyResetOtpDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(email);

    if (!this.isEligibleForSelfReactivation(user)) {
      throw new BadRequestException(
        'Invalid or expired account reactivation request.',
      );
    }

    const now = new Date();
    const result = await this.dataSource.transaction(async (manager) => {
      const lockedUser = await manager
        .createQueryBuilder(User, 'user')
        .where('user.userId = :userId', { userId: user.userId })
        .andWhere('user.deletedAt IS NULL')
        .setLock('pessimistic_write')
        .getOne();

      if (!this.isEligibleForSelfReactivation(lockedUser)) {
        return { status: 'INVALID' as const };
      }

      const otpResult = await this.verifyOneTimeCode(
        manager,
        lockedUser.userId,
        dto.otp,
        now,
      );

      if (otpResult.status !== 'VALID') {
        return otpResult;
      }

      otpResult.resetOtp.usedAt = now;
      await manager.save(PasswordResetOtp, otpResult.resetOtp);

      lockedUser.isActive = true;
      await manager.save(User, lockedUser);

      await manager
        .createQueryBuilder()
        .update(RefreshToken)
        .set({ revokedAt: now })
        .where('"userId" = :userId', { userId: lockedUser.userId })
        .andWhere('"revokedAt" IS NULL')
        .execute();

      return {
        status: 'REACTIVATED' as const,
        userId: lockedUser.userId,
        role: lockedUser.role,
      };
    });

    switch (result.status) {
      case 'REACTIVATED':
        await this.auditService?.recordSafe({
          category: AuditCategory.AUTH,
          action: 'ACCOUNT_REACTIVATED',
          actorId: result.userId,
          actorRole: result.role,
          targetType: 'User',
          targetId: result.userId,
          metadata: { oldIsActive: false, newIsActive: true },
        });

        return {
          message: 'Account reactivated successfully. Please log in again.',
          data: { userId: result.userId, isActive: true },
        };
      case 'INVALID_OTP':
        throw new BadRequestException(
          result.attemptsRemaining > 0
            ? `Invalid OTP. ${result.attemptsRemaining} attempts remaining.`
            : 'Too many incorrect attempts. Request a new OTP.',
        );
      case 'EXPIRED':
        throw new BadRequestException(
          'OTP has expired. Please request a new OTP.',
        );
      case 'ATTEMPTS_EXCEEDED':
        throw new BadRequestException(
          'Too many incorrect attempts. Request a new OTP.',
        );
      default:
        throw new BadRequestException(
          'Invalid or expired account reactivation request.',
        );
    }
  }

  async verifyResetOtp(dto: VerifyResetOtpDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(email);

    if (!user || !user.isActive || user.deletedAt) {
      throw new BadRequestException(
        'Invalid or expired password reset request.',
      );
    }

    const now = new Date();

    const result = await this.dataSource.transaction(async (manager) => {
      // Lock the user row to prevent concurrent reset operations.
      const lockedUser = await manager
        .createQueryBuilder(User, 'user')
        .where('user.userId = :userId', { userId: user.userId })
        .andWhere('user.deletedAt IS NULL')
        .setLock('pessimistic_write')
        .getOne();

      if (!lockedUser || !lockedUser.isActive || lockedUser.deletedAt) {
        return { status: 'INVALID' as const };
      }

      const otpResult = await this.verifyOneTimeCode(
        manager,
        lockedUser.userId,
        dto.otp,
        now,
      );
      if (otpResult.status !== 'VALID') {
        return otpResult;
      }
      const resetOtp = otpResult.resetOtp;

      // Generate a secure password-reset token.
      const resetToken = randomBytes(32).toString('hex');
      const tokenHash = this.hashPasswordResetToken(resetToken);

      // Reset token expires after 5 minutes.
      const expiresAt = new Date(now.getTime() + OTP_LIFETIME_MS);

      // Find the existing reset-token record.
      let passwordResetToken = await manager
        .createQueryBuilder(PasswordResetToken, 'reset_token')
        .where('reset_token.userId = :userId', {
          userId: lockedUser.userId,
        })
        .setLock('pessimistic_write')
        .getOne();

      if (!passwordResetToken) {
        passwordResetToken = manager.create(PasswordResetToken, {
          userId: lockedUser.userId,
          tokenHash,
          expiresAt,
          usedAt: null,
        });
      } else {
        passwordResetToken.tokenHash = tokenHash;
        passwordResetToken.expiresAt = expiresAt;
        passwordResetToken.usedAt = null;
      }

      await manager.save(PasswordResetToken, passwordResetToken);

      // Consume the OTP so it cannot be reused.
      resetOtp.usedAt = now;
      await manager.save(PasswordResetOtp, resetOtp);

      return {
        status: 'SUCCESS' as const,
        resetToken,
      };
    });

    // Handle the transaction result.
    switch (result.status) {
      case 'SUCCESS':
        return {
          message:
            'OTP verified successfully. You can now reset your password.',
          data: {
            resetToken: result.resetToken,
            expiresIn: 300,
          },
        };

      case 'INVALID_OTP':
        throw new BadRequestException(
          result.attemptsRemaining > 0
            ? `Invalid OTP. ${result.attemptsRemaining} attempts remaining.`
            : 'Too many incorrect attempts. Request a new OTP.',
        );

      case 'EXPIRED':
        throw new BadRequestException(
          'OTP has expired. Please request a new OTP.',
        );

      case 'ATTEMPTS_EXCEEDED':
        throw new BadRequestException(
          'Too many incorrect attempts. Request a new OTP.',
        );

      default:
        throw new BadRequestException(
          'Invalid or expired password reset request.',
        );
    }
  }

  async resetPassword(dto: ResetPasswordDto) {
    if (dto.newPassword !== dto.confirmNewPassword) {
      throw new BadRequestException(
        'New password and confirm password do not match.',
      );
    }

    const tokenHash = this.hashPasswordResetToken(dto.resetToken);
    const now = new Date();

    const result = await this.dataSource.transaction(async (manager) => {
      // Find and lock the reset token and its associated user.
      const resetToken = await manager
        .createQueryBuilder(PasswordResetToken, 'reset_token')
        .innerJoinAndSelect('reset_token.user', 'u')
        .addSelect('u.password')
        .where('reset_token.tokenHash = :tokenHash', { tokenHash })
        .setLock('pessimistic_write', undefined, ['reset_token', 'u'])
        .getOne();

      if (!resetToken || resetToken.usedAt) {
        return { status: 'INVALID' as const };
      }

      // Check reset-token expiration.
      if (resetToken.expiresAt <= now) {
        resetToken.usedAt = now;
        await manager.save(PasswordResetToken, resetToken);

        return { status: 'EXPIRED' as const };
      }

      const user = resetToken.user;

      if (!user.isActive || user.deletedAt) {
        return { status: 'INVALID' as const };
      }

      // Prevent resetting to the existing password.
      const isSamePassword = await bcrypt.compare(
        dto.newPassword,
        user.password,
      );

      if (isSamePassword) {
        return { status: 'SAME_PASSWORD' as const };
      }

      // Hash the new password.
      const passwordHash = await bcrypt.hash(
        dto.newPassword,
        this.configService.getOrThrow<number>('BCRYPT_ROUNDS'),
      );

      // Update the user's password.
      await manager.update(
        User,
        { userId: user.userId },
        { password: passwordHash },
      );

      // Immediately consume the reset token.
      resetToken.usedAt = now;
      await manager.save(PasswordResetToken, resetToken);

      // Revoke all active refresh-token sessions.
      await manager
        .createQueryBuilder()
        .update(RefreshToken)
        .set({ revokedAt: now })
        .where('"userId" = :userId', { userId: user.userId })
        .andWhere('"revokedAt" IS NULL')
        .execute();

      return { status: 'SUCCESS' as const, userId: user.userId, role: user.role };
    });

    // Handle transaction result.
    switch (result.status) {
      case 'SUCCESS':
        await this.auditService?.recordSafe({
          category: AuditCategory.AUTH,
          action: 'PASSWORD_RESET',
          actorId: result.userId,
          actorRole: result.role,
          targetType: 'User',
          targetId: result.userId,
        });
        return {
          message:
            'Password reset successful. Please log in again with your new password.',
        };

      case 'EXPIRED':
        throw new BadRequestException(
          'Password reset token has expired. Please request a new OTP.',
        );

      case 'SAME_PASSWORD':
        throw new BadRequestException(
          'New password must be different from your current password.',
        );

      default:
        throw new BadRequestException(
          'Invalid or expired password reset token.',
        );
    }
  }
}
