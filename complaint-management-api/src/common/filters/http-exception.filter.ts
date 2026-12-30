import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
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

    const isHttpException = exception instanceof HttpException;

    const statusCode = isHttpException ? exception.getStatus() : 500;

    const exceptionResponse = isHttpException ? exception.getResponse() : null;

    let message: string | string[] = 'Internal server error';
    let error = 'InternalServerError';

    if (statusCode < 500 && isHttpException) {
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (
        typeof exceptionResponse === 'object' &&
        typeof exceptionResponse !== null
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
        } else {
          error = exception.name;
        }
      }
    }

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
}
