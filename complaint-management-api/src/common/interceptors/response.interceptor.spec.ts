import { CallHandler, ExecutionContext, StreamableFile } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { ResponseInterceptor } from './response.interceptor.js';

function createNext(value: unknown): CallHandler {
  return {
    handle: () => of(value),
  };
}

describe('ResponseInterceptor', () => {
  const interceptor = new ResponseInterceptor();
  const context = {} as ExecutionContext;

  it('wraps raw array data in the standard success envelope', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(context, createNext([{ id: 1 }])),
    );

    expect(result).toEqual({
      success: true,
      message: 'Request successful',
      data: [{ id: 1 }],
      meta: null,
    });
  });

  it('preserves message, data, and pagination meta when provided by service', async () => {
    const payload = {
      message: 'Users retrieved',
      data: [{ userId: 1 }],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    };

    const result = await firstValueFrom(
      interceptor.intercept(context, createNext(payload)),
    );

    expect(result).toEqual({
      success: true,
      message: 'Users retrieved',
      data: [{ userId: 1 }],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  });

  it('does not double-wrap when data is explicitly null', async () => {
    const payload = {
      message: 'User deleted successfully',
      data: null,
    };

    const result = await firstValueFrom(
      interceptor.intercept(context, createNext(payload)),
    );

    expect(result).toEqual({
      success: true,
      message: 'User deleted successfully',
      data: null,
      meta: null,
    });
  });

  it('does not double-wrap an already-wrapped success response', async () => {
    const alreadyWrapped = {
      success: true,
      message: 'Already wrapped',
      data: { ok: true },
      meta: null,
    };

    const result = await firstValueFrom(
      interceptor.intercept(context, createNext(alreadyWrapped)),
    );

    expect(result).toEqual(alreadyWrapped);
  });

  it('passes through StreamableFile untouched', async () => {
    const file = new StreamableFile(Buffer.from('hello'));

    const result = await firstValueFrom(
      interceptor.intercept(context, createNext(file)),
    );

    expect(result).toBe(file);
  });
});
