import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import { UsersService } from '../users/users.service.js';
import { JwtAuthStrategy } from './jwt-auth.strategy.js';

function createStrategy(findAuthUserById: ReturnType<typeof vi.fn>) {
  const configService = {
    getOrThrow: vi.fn().mockReturnValue('test-secret-key'),
  } as unknown as ConfigService;

  const usersService = {
    findAuthUserById,
  } as unknown as UsersService;

  return new JwtAuthStrategy(configService, usersService);
}

describe('JwtAuthStrategy', () => {
  it('returns IAuthUser for a valid active user', async () => {
    const strategy = createStrategy(
      vi.fn().mockResolvedValue({
        userId: 10,
        email: 'user@example.com',
        role: UserRoles.USER,
        isActive: true,
      }),
    );

    const result = await strategy.validate({
      sub: 10,
      email: 'user@example.com',
    });

    expect(result).toEqual({
      userId: 10,
      email: 'user@example.com',
      role: UserRoles.USER,
    });
  });

  it('throws UnauthorizedException for invalid sub in payload', async () => {
    const findAuthUserById = vi.fn();
    const strategy = createStrategy(findAuthUserById);

    await expect(
      strategy.validate({ sub: 0, email: 'user@example.com' }),
    ).rejects.toThrow(UnauthorizedException);

    expect(findAuthUserById).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedException when user is not found or soft-deleted', async () => {
    const strategy = createStrategy(vi.fn().mockResolvedValue(null));

    await expect(
      strategy.validate({ sub: 99, email: 'missing@example.com' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('throws ForbiddenException when user account is inactive', async () => {
    const strategy = createStrategy(
      vi.fn().mockResolvedValue({
        userId: 11,
        email: 'inactive@example.com',
        role: UserRoles.USER,
        isActive: false,
      }),
    );

    await expect(
      strategy.validate({ sub: 11, email: 'inactive@example.com' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects an existing access token on validation after account deactivation', async () => {
    const findAuthUserById = vi
      .fn()
      .mockResolvedValueOnce({
        userId: 12,
        email: 'user@example.com',
        role: UserRoles.USER,
        isActive: true,
      })
      .mockResolvedValueOnce({
        userId: 12,
        email: 'user@example.com',
        role: UserRoles.USER,
        isActive: false,
      });
    const strategy = createStrategy(findAuthUserById);
    const payload = { sub: 12, email: 'user@example.com' };

    await expect(strategy.validate(payload)).resolves.toMatchObject({
      userId: 12,
    });
    await expect(strategy.validate(payload)).rejects.toThrow(
      ForbiddenException,
    );

    expect(findAuthUserById).toHaveBeenCalledTimes(2);
  });
});
