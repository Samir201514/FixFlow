import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../constants/auth.constants.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

function createMockContext(): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  it('allows @Public() routes without calling Passport AuthGuard', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(true),
    } as unknown as Reflector;
    const guard = new JwtAuthGuard(reflector);
    const context = createMockContext();

    const superSpy = vi.spyOn(
      Object.getPrototypeOf(JwtAuthGuard.prototype) as InstanceType<
        ReturnType<typeof AuthGuard>
      >,
      'canActivate',
    );

    expect(guard.canActivate(context)).toBe(true);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    expect(superSpy).not.toHaveBeenCalled();

    superSpy.mockRestore();
  });

  it('delegates protected routes to Passport AuthGuard("jwt")', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const guard = new JwtAuthGuard(reflector);
    const context = createMockContext();

    const superSpy = vi
      .spyOn(
        Object.getPrototypeOf(JwtAuthGuard.prototype) as InstanceType<
          ReturnType<typeof AuthGuard>
        >,
        'canActivate',
      )
      .mockReturnValue(true);

    expect(guard.canActivate(context)).toBe(true);
    expect(superSpy).toHaveBeenCalledWith(context);

    superSpy.mockRestore();
  });
});
