/**
 * Standard pagination metadata returned in paginated API responses.
 */
export interface IPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/**
 * Standard API success response envelope produced by ResponseInterceptor.
 */
export interface IApiSuccessResponse<T = unknown> {
  success: true;
  message: string;
  data: T;
  meta: IPaginationMeta | null;
}

/**
 * Standard API error response envelope produced by HttpExceptionFilter.
 */
export interface IApiErrorResponse {
  success: false;
  statusCode: number;
  error: string;
  message: string | string[];
  method: string;
  path: string;
  requestId: string | null;
  timestamp: string;
}
