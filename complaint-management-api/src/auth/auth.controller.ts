import {
  Controller,
  Get,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Headers,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { LoginDto } from './dto/login.dto.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';
import { Public } from '../common/decorators/public.decorator.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { VerifyResetOtpDto } from './dto/verify-reset-otp.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a new USER account' })
  @ApiResponse({ status: 201, description: 'Registered successfully' })
  @ApiResponse({ status: 409, description: 'Email already registered' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in and receive an access token' })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  @ApiResponse({ status: 403, description: 'Account deactivated' })
  @ApiResponse({
    status: 429,
    description: 'Too many login attempts. Try again later.',
  })
  login(@Body() dto: LoginDto, @Headers('user-agent') userAgent?: string) {
    return this.authService.login(dto, userAgent ?? null);
  }

  @Get('profile')
  @ApiOperation({ summary: 'Retrieve the authenticated user profile' })
  @ApiResponse({ status: 200, description: 'Profile retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  profile(@CurrentUser() user: IAuthUser) {
    return this.authService.profile(user.userId);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate refresh token and issue a new access token',
  })
  @ApiResponse({ status: 200, description: 'Token refreshed successfully' })
  @ApiResponse({ status: 401, description: 'Invalid or expired refresh token' })
  refresh(
    @Body() dto: RefreshTokenDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.refresh(dto, userAgent ?? null);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log out from the current session' })
  @ApiResponse({ status: 200, description: 'Logout successful' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  logout(@Body() dto: RefreshTokenDto, @CurrentUser() user: IAuthUser) {
    return this.authService.logout(dto, user.userId);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log out from all devices' })
  @ApiResponse({ status: 200, description: 'Logged out from all devices' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  logoutAll(@CurrentUser() user: IAuthUser) {
    return this.authService.logoutAll(user.userId);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'Retrieve all active login sessions' })
  @ApiResponse({
    status: 200,
    description: 'Active sessions retrieved successfully',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getActiveSessions(@CurrentUser() user: IAuthUser) {
    return this.authService.getActiveSessions(user.userId);
  }

  @Delete('sessions/:sessionId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke a specific login session' })
  @ApiResponse({ status: 200, description: 'Session revoked successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  revokeSession(
    @Param('sessionId') sessionId: string,
    @CurrentUser() user: IAuthUser,
  ) {
    return this.authService.revokeSession(user.userId, sessionId);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change the authenticated user password' })
  @ApiResponse({
    status: 200,
    description: 'Password changed successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'New password is identical to current password',
  })
  @ApiResponse({
    status: 401,
    description: 'Current password is incorrect',
  })
  @ApiResponse({
    status: 403,
    description: 'Account is deactivated',
  })
  changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentUser() user: IAuthUser,
  ) {
    return this.authService.changePassword(user.userId, dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a password reset OTP by email' })
  @ApiResponse({
    status: 200,
    description: 'Password reset instructions response',
  })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  @Post('reactivation/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Request an email OTP to reactivate an inactive USER or STAFF account',
  })
  @ApiResponse({
    status: 200,
    description: 'Generic account reactivation instructions response',
  })
  @ApiResponse({
    status: 429,
    description: 'Too many requests. Try again later.',
  })
  requestAccountReactivation(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestAccountReactivation(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  @Post('reactivation/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify an account reactivation OTP and reactivate the account',
  })
  @ApiResponse({
    status: 200,
    description: 'Account reactivated successfully; log in again to obtain tokens',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or expired OTP',
  })
  @ApiResponse({
    status: 429,
    description: 'Too many verification requests. Try again later.',
  })
  reactivateAccountWithOtp(@Body() dto: VerifyResetOtpDto) {
    return this.authService.reactivateAccountWithOtp(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  @Post('verify-reset-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify password reset OTP and issue reset token' })
  @ApiResponse({
    status: 200,
    description: 'OTP verified and password reset token issued',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or expired OTP',
  })
  verifyResetOtp(@Body() dto: VerifyResetOtpDto) {
    return this.authService.verifyResetOtp(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using a verified reset token' })
  @ApiResponse({
    status: 200,
    description: 'Password reset successful',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or expired reset token or invalid new password',
  })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }
}
