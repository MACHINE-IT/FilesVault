import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiError } from '@lifevault/shared';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

/**
 * Returns one error shape for every failure. Internal errors are logged with the request id
 * but never leak stack traces, database errors or other internals to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const requestId = request.header('x-request-id') ?? randomUUID();
    const isHttp = exception instanceof HttpException;
    const statusCode = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    if (!isHttp || statusCode >= 500) {
      this.logger.error({ requestId, path: request.path, err: String(exception) });
    }

    const body: ApiError = {
      statusCode,
      // eslint-disable-next-line security/detect-object-injection -- numeric enum reverse lookup, not user-controlled
      code: HttpStatus[statusCode] ?? 'ERROR',
      message: isHttp && statusCode < 500 ? exception.message : 'Something went wrong',
      requestId,
    };

    response.status(statusCode).json(body);
  }
}
