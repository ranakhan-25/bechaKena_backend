import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';

/**
 * One success shape for the whole API: { success: true, data: ... }
 * Controllers return plain data; wrapping happens only here.
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, { success: true; data: T }> {
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<{ success: true; data: T }> {
    // Socket.IO acks keep their own shape ({ ok, message }).
    if (context.getType() !== 'http') return next.handle() as never;
    return next.handle().pipe(map((data) => ({ success: true as const, data })));
  }
}
