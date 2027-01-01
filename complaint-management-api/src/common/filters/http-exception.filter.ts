import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { MulterError } from 'multer';
import { QueryFailedError } from 'typeorm';
import type { IApiErrorResponse } from '../interfaces/api-response.interface.js';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    if (res.headersSent) {
      return;
    }

    const mapped = this.resolveException(exception);
    const { statusCode, message, error } = mapped;

    if (statusCode >= 500) {
      this.logger.error(
        `HTTP ${statusCode} - ${req.method} ${req.originalUrl}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    const requestId =
      typeof res.locals.requestId === 'string' ? res.locals.requestId : null;

    const body: IApiErrorResponse = {
      success: false,
      statusCode,
      error,
      message,
      method: req.method,
      path: req.originalUrl,
      requestId,
      timestamp: new Date().toISOString(),
    };

    res.status(statusCode).json(body);
  }

  private resolveException(exception: unknown): {
    statusCode: number;
    message: string | string[];
    error: string;
  } {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      if (statusCode >= 500) {
        return {
          statusCode,
          message: 'Internal server error',
          error: 'InternalServerError',
        };
      }

      const exceptionResponse = exception.getResponse();
      let message: string | string[] = 'Request failed';
      let error = exception.name;

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const response = exceptionResponse as Record<string, unknown>;
        if (
          typeof response.message === 'string' ||
          (Array.isArray(response.message) &&
            response.message.every((item) => typeof item === 'string'))
        ) {
          message = response.message as string | string[];
        }
        if (typeof response.error === 'string') {
          error = response.error;
        }
      }

      return { statusCode, message, error };
    }

    if (exception instanceof MulterError) {
      if (exception.code === 'LIMIT_FILE_SIZE') {
        return {
          statusCode: 413,
          message: 'Uploaded file exceeds the maximum allowed size',
          error: 'Payload Too Large',
        };
      }
      return {
        statusCode: 400,
        message: 'Invalid file upload request',
        error: 'Bad Request',
      };
    }

    if (exception instanceof QueryFailedError) {
      const driverError = exception.driverError as
        | { code?: string }
        | undefined;
      const pgCode = driverError?.code;
      if (pgCode === '23505') {
        return {
          statusCode: 409,
          message: 'Resource already exists',
          error: 'Conflict',
        };
      }
      if (pgCode === '23503' || pgCode === '22P02' || pgCode === '23502') {
        return {
          statusCode: 400,
          message: 'Invalid database reference or input format',
          error: 'Bad Request',
        };
      }
    }

    return {
      statusCode: 500,
      message: 'Internal server error',
      error: 'InternalServerError',
    };
  }
}
