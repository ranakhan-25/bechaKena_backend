import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { Role, type StaffPermission } from '../constants/roles';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import type { AuthenticatedUser } from '../types/authenticated-user';

/**
 * Global staff-permission check. Only staff accounts are restricted;
 * the shop owner and admin always pass.
 */
@Injectable()
export class StaffPermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true; // WS: gateway auth
    const required = this.reflector.getAllAndOverride<StaffPermission[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) {
      return true;
    }
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    if (!request.user) {
      throw new UnauthorizedException('Login required');
    }
    if (request.user.role === Role.ADMIN || !request.user.isStaff) {
      return true;
    }
    const granted = request.user.staffPermissions ?? [];
    if (!required.every((permission) => granted.includes(permission))) {
      throw new ForbiddenException('Your staff account does not have this permission');
    }
    return true;
  }
}
