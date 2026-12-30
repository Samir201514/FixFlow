import { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it } from 'vitest';
import { UserRoles } from '../enums/user-roles.enum.js';
import type { IAuthUser } from '../interfaces/auth-user.interface.js';
import { CurrentUser } from './current-user.decorator.js';

function getParamDecoratorFactory(
  decorator: (...args: any[]) => ParameterDecorator,
  data?: keyof IAuthUser,
) {
  class TestController {
    test(@decorator(data) _user: unknown) {}
  }

  const metadata = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    TestController,
    'test',
  ) as Record<string, { factory: (d: unknown, ctx: ExecutionContext) => unknown }>;

  const key = Object.keys(metadata)[0];
  return metadata[key].factory;
}

function createMockContext(user?: IAuthUser): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('CurrentUser decorator', () => {
  const authUser: IAuthUser = {
    userId: 42,
    email: 'staff@fixflow.test',
    role: UserRoles.STAFF,
  };

  it('returns the full IAuthUser object when no key is provided', () => {
    const factory = getParamDecoratorFactory(CurrentUser);
    const result = factory(undefined, createMockContext(authUser));

    expect(result).toEqual(authUser);
  });

  it('returns the requested property when a key is provided', () => {
    const factory = getParamDecoratorFactory(CurrentUser, 'userId');
    const result = factory('userId', createMockContext(authUser));

    expect(result).toBe(42);
  });

  it('returns undefined when request.user is absent', () => {
    const factory = getParamDecoratorFactory(CurrentUser);
    const result = factory(undefined, createMockContext(undefined));

    expect(result).toBeUndefined();
  });
});
