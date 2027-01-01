import {
  ArgumentsHost,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { MulterError } from 'multer';
import { QueryFailedError } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from './http-exception.filter.js';

function createMockHost(requestId?: string) {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });

  const req = {
    method: 'POST',
    originalUrl: '/api/test',
  };

  const res = {
    headersSent: false,
    locals: requestId ? { requestId } : {},
    status,
  };

  const host = {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();

  it('formats standard HttpException with requestId', () => {
    const { host, status, json } = createMockHost('req-123');

    filter.catch(new ForbiddenException('Access denied'), host);

    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 403,
        error: 'Forbidden',
        message: 'Access denied',
        method: 'POST',
        path: '/api/test',
        requestId: 'req-123',
      }),
    );
  });

  it('preserves ValidationPipe array messages on 400 BadRequestException', () => {
    const { host, status, json } = createMockHost('req-456');

    filter.catch(
      new BadRequestException(['email must be an email', 'name is required']),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 400,
        error: 'Bad Request',
        message: ['email must be an email', 'name is required'],
        requestId: 'req-456',
      }),
    );
  });

  it('masks unexpected 500 errors and never leaks stack traces', () => {
    const { host, status, json } = createMockHost();

    filter.catch(new Error('Database password leaked in stack'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 500,
        error: 'InternalServerError',
        message: 'Internal server error',
        requestId: null,
      }),
    );
    const payload = json.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.stack).toBeUndefined();
  });

  it('maps MulterError LIMIT_FILE_SIZE to 413 Payload Too Large', () => {
    const { host, status, json } = createMockHost('req-multer');

    filter.catch(new MulterError('LIMIT_FILE_SIZE'), host);

    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 413,
        error: 'Payload Too Large',
        requestId: 'req-multer',
      }),
    );
  });

  it('maps PostgreSQL unique violation (23505) to 409 Conflict without leaking SQL', () => {
    const { host, status, json } = createMockHost('req-pg');
    const dbError = new QueryFailedError('INSERT INTO users ...', [], {
      code: '23505',
    } as unknown as Error);

    filter.catch(dbError, host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 409,
        error: 'Conflict',
        message: 'Resource already exists',
        requestId: 'req-pg',
      }),
    );
  });
});
