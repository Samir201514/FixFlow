import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import type {
  IApiSuccessResponse,
  IPaginationMeta,
} from '../interfaces/api-response.interface.js';

@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<
  T,
  IApiSuccessResponse<T> | StreamableFile
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<IApiSuccessResponse<T> | StreamableFile> {
    return next.handle().pipe(
      map((response) => {
        if (response instanceof StreamableFile) {
          return response;
        }

        if (
          typeof response === 'object' &&
          response !== null &&
          !Array.isArray(response)
        ) {
          const record = response as Record<string, unknown>;

          if (record.success === true && 'data' in record) {
            return response as unknown as IApiSuccessResponse<T>;
          }

          return {
            success: true,
            message:
              typeof record.message === 'string'
                ? record.message
                : 'Request successful',
            data: ('data' in record ? record.data : null) as T,
            meta: (record.meta as IPaginationMeta | null | undefined) ?? null,
          };
        }

        return {
          success: true,
          message: 'Request successful',
          data: (response ?? null) as T,
          meta: null,
        };
      }),
    );
  }
}
