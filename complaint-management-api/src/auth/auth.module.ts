import { Module } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { UsersModule } from '../users/users.module.js';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthStrategy } from './jwt-auth.strategy.js';
import { PassportModule } from '@nestjs/passport';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { EmailService } from './email.service.js';
import { PasswordResetOtp } from './entities/password-reset-otp.entity.js';
import { ThrottlerModule } from '@nestjs/throttler';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';

@Module({
  imports: [
    UsersModule,
    PassportModule,
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'LoginRateLimiting',
          ttl: 60000,
          limit: 5,
        },
      ],
      errorMessage: (_context, detail) =>
        `Too many login requests. Please try again in ${Math.ceil(
          detail.timeToExpire / 1000,
        )} seconds.`,
    }),
    TypeOrmModule.forFeature([
      RefreshToken,
      PasswordResetOtp,
      PasswordResetToken,
    ]),
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET_KEY'),
        signOptions: {
          expiresIn:
            configService.getOrThrow<`${number}${'s' | 'm' | 'h' | 'd'}`>(
              'JWT_EXPIRES_IN',
            ),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    EmailService,
    JwtAuthStrategy,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
