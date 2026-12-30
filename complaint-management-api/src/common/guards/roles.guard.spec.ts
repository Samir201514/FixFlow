import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../constants/auth.constants.js';
import { UserRoles } from '../enums/user-roles.enum.js';
import { RolesGuard } from './roles.guard.js';

function createMockContext(user?: unknown): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  it('allows @Public() routes even if roles metadata exists', () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => {
        if (key === IS_PUBLIC_KEY) return true;
        if (key === ROLES_KEY) return [UserRoles.ADMIN];
        return undefined;
      }),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(createMockContext())).toBe(true);
  });

  it('allows access when no roles metadata is defined', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(
      guard.canActivate(
        createMockContext({
          userId: 1,
          email: 'u@example.com',
          role: UserRoles.USER,
        }),
      ),
    ).toBe(true);
  });

  it('grants access when user has a required role', () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => {
        if (key === IS_PUBLIC_KEY) return false;
        if (key === ROLES_KEY) return [UserRoles.ADMIN, UserRoles.STAFF];
        return undefined;
      }),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(
      guard.canActivate(
        createMockContext({
          userId: 2,
          email: 'staff@example.com',
          role: UserRoles.STAFF,
        }),
      ),
    ).toBe(true);
  });

  it('denies access when user is missing from request', () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => {
        if (key === IS_PUBLIC_KEY) return false;
        if (key === ROLES_KEY) return [UserRoles.ADMIN];
        return undefined;
      }),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(createMockContext(undefined))).toThrow(
      ForbiddenException,
    );
  });

  it('denies access when user has an incorrect role', () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => {
        if (key === IS_PUBLIC_KEY) return false;
        if (key === ROLES_KEY) return [UserRoles.ADMIN];
        return undefined;
      }),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() =>
      guard.canActivate(
        createMockContext({
          userId: 3,
          email: 'user@example.com',
          role: UserRoles.USER,
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('denies access when role is not a valid UserRoles member', () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => {
        if (key === IS_PUBLIC_KEY) return false;
        if (key === ROLES_KEY) return ['OWNER'];
        return undefined;
      }),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() =>
      guard.canActivate(
        createMockContext({
          userId: 4,
          email: 'owner@example.com',
          role: 'OWNER',
        }),
      ),
    ).toThrow(ForbiddenException);
  });
});
