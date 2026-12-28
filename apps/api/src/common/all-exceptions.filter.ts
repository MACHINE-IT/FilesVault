import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiError } from '@filesvault/shared';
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

    const issues = isHttp && statusCode < 500 ? validationMessages(exception) : undefined;
    const body: ApiError = {
      statusCode,
      code: (isHttp ? customCode(exception) : undefined) ?? defaultCode(statusCode),
      message: issues?.[0] ?? (isHttp && statusCode < 500 ? exception.message : 'Something went wrong'),
      requestId,
      ...(issues ? { details: issues } : {}),
    };

    response.status(statusCode).json(body);
  }
}

/** A stable machine-readable code that a route chose on purpose, e.g. REAUTH_REQUIRED. */
function customCode(exception: HttpException): string | undefined {
  const response = exception.getResponse();
  if (typeof response === 'object' && 'code' in response && typeof response.code === 'string') return response.code;
  return undefined;
}

function defaultCode(statusCode: number): string {
  // eslint-disable-next-line security/detect-object-injection -- numeric enum reverse lookup, not user-controlled
  return HttpStatus[statusCode] ?? 'ERROR';
}

/** Validation failures carry one message per problem. The first becomes the message, all of them go in `details`. */
function validationMessages(exception: HttpException): string[] | undefined {
  const response = exception.getResponse();
  if (typeof response === 'object' && 'message' in response && Array.isArray(response.message)) {
    return response.message.filter((m): m is string => typeof m === 'string');
  }
  return undefined;
}
