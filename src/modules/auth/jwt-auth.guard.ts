import { Injectable, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';

import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';

/**
 * Global authentication guard: every route needs a valid JWT unless
 * marked with @Public(). Public routes still get OPTIONAL auth: a
 * valid session populates request.user (so per-role site settings
 * can resolve the audience server-side), a missing/invalid token
 * simply continues as guest — never an error on a public route.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  private isPublic(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false
    );
  }

  canActivate(context: ExecutionContext) {
    // Socket.IO handlers authenticate in the gateway itself
    // (cookie JWT on connect); the HTTP passport guard cannot
    // read a socket handshake and would block every message.
    if (context.getType() !== 'http') return true;
    // Always run passport so a valid cookie session is attached;
    // handleRequest decides whether missing auth is an error.
    return super.canActivate(context);
  }

  handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser | false,
    _info: unknown,
    context: ExecutionContext,
  ): TUser {
    if (user) return user;
    if (this.isPublic(context)) return undefined as TUser;
    throw err instanceof Error ? err : new UnauthorizedException();
  }
}
