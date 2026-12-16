import {
  ForbiddenException, Injectable, UnauthorizedException,
  type CanActivate, type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { Role } from "../constants/roles";
import { REQUIRED_PERMISSION_KEY } from "../decorators/require-permission.decorator";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";
import type { AuthenticatedUser } from "../types/authenticated-user";

/**
 * Granular permission check (user rule, 2026-12-14): the effective
 * permission set (per-user tick override, else role defaults) is
 * resolved from the DB in JwtStrategy and attached to the request;
 * this guard only compares. UI hiding is never the security.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true; // WS: gateway auth
    const required = this.reflector.getAllAndOverride<string[] | undefined>(
      REQUIRED_PERMISSION_KEY, [context.getHandler(), context.getClass()],
    );
    if (!required?.length) return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(), context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    if (!request.user) throw new UnauthorizedException("আগে লগইন করুন");
    if (request.user.role === Role.ADMIN) return true;
    const held = new Set(request.user.permissions ?? []);
    const missing = required.filter((p) => !held.has(p));
    if (missing.length) {
      throw new ForbiddenException({
        code: "PERMISSION_DENIED",
        message: `এই কাজের পারমিশন আপনার নেই (${missing.join(", ")})। অ্যাডমিন বা ব্যবসার মালিকের কাছে পারমিশন চান।`,
      });
    }
    return true;
  }
}
