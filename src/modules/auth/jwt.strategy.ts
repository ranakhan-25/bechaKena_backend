import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import type { Env } from '../../config/env.schema';
import type { Role, StaffPermission } from '../../common/constants/roles';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

export interface JwtPayload {
  sub: string;
  phone: string;
  role: Role;
  shopId?: string;
  isStaff?: boolean;
  staffPermissions?: StaffPermission[];
}

/**
 * Verifies the access token on every authenticated request.
 * Token issuing (OTP login, refresh rotation) is added with the auth
 * feature; the payload shape above is the contract it must follow.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService<Env, true>) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (request: { cookies?: Record<string, string> }) =>
          request?.cookies?.access_token ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_ACCESS_SECRET', { infer: true }),
    });
  }

  validate(payload: JwtPayload): AuthenticatedUser {
    if (!payload?.sub || !payload?.role) {
      throw new UnauthorizedException('Invalid token');
    }
    return {
      id: payload.sub,
      phone: payload.phone,
      role: payload.role,
      shopId: payload.shopId,
      isStaff: payload.isStaff,
      staffPermissions: payload.staffPermissions,
    };
  }
}
