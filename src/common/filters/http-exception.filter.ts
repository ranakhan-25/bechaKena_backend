import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/**
 * One error shape for the whole API:
 * { success: false, error: { code, message, details? } }
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      // Socket.IO: gateway handlers return { ok: false } acks;
      // never try to write an HTTP response to a socket.
      this.logger.error(`WS error: ${exception instanceof Error ? exception.message : String(exception)}`);
      return;
    }
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let details: unknown;
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        const rawMessage = record.message;
        if (typeof record.code === 'string') code = record.code;
        if (Array.isArray(rawMessage)) {
          message = 'Validation failed';
          details = rawMessage;
        } else if (typeof rawMessage === 'string') {
          message = rawMessage;
        }
      }
    } else {
      // Log the REAL cause (e.g. Sequelize/Postgres "relation
      // \"site_settings\" does not exist" + pg error code) — a bare
      // "Error" stack made diagnosis impossible (user report,
      // 2026-12-14). Message/code only, never credentials/SQL params.
      const err = exception as {
        message?: string; stack?: string;
        parent?: { message?: string; code?: string };
        original?: { message?: string; code?: string };
      };
      const cause = err?.parent ?? err?.original;
      this.logger.error(
        `${request.method} ${request.url} -> ${err?.message ?? String(exception)}` +
          (cause?.message && cause.message !== err?.message
            ? ` | cause: ${cause.message}`
            : '') +
          (cause?.code ? ` | pg code: ${cause.code}` : ''),
        err?.stack,
      );
    }

    response.status(status).json({
      success: false,
      error: {
        code: code ?? HttpStatus[status] ?? 'ERROR',
        message,
        ...(details !== undefined ? { details } : {}),
      },
    });
  }
}
