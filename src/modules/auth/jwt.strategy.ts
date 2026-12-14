import { ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { InjectModel } from "@nestjs/sequelize";
import { ExtractJwt, Strategy } from "passport-jwt";
import { Role, type StaffPermission } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import type { Env } from "../../config/env.schema";
import { User, UserStatus } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";

export interface JwtPayload {
  sub: string; phone: string; email?: string; role: string;
  shopId?: string; sellerId?: string; isStaff?: boolean; staffPermissions?: StaffPermission[];
}

/**
 * Access token is read ONLY from the httpOnly cookie (user rule:
 * tokens in http cookie, never localStorage/Bearer from the browser).
 * Employee approval is re-checked against the DB on every request,
 * so a rejected/pending employee cannot use a stale token.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService<Env, true>, @InjectModel(User) private readonly users: typeof User, private readonly access: AccessService) {
    const cookieName = config.get("ACCESS_TOKEN_COOKIE", { infer: true });
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: { cookies?: Record<string, string> }) => request?.cookies?.[cookieName] ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: config.get("JWT_ACCESS_SECRET", { infer: true }),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (!payload?.sub || !payload?.role) throw new UnauthorizedException("সেশন শেষ হয়ে গেছে, আবার লগইন করুন");
    const user = await this.users.findByPk(payload.sub);
    if (!user || user.role !== payload.role) throw new UnauthorizedException("সেশন শেষ হয়ে গেছে, আবার লগইন করুন");
    // Banned/rejected/pending accounts lose access immediately,
    // even with a still-valid access cookie (user rule, 2026-12-14).
    if (user.status === UserStatus.BANNED)
      throw new ForbiddenException({ code: "ACCOUNT_BANNED", message: "আপনার অ্যাকাউন্ট ব্যান করা হয়েছে" });
    if (user.status === UserStatus.REJECTED)
      throw new ForbiddenException({ code: "ACCOUNT_REJECTED", message: "আপনার অ্যাকাউন্ট প্রত্যাখ্যান করা হয়েছে" });
    if (user.role === Role.EMPLOYEE && user.status !== UserStatus.ACTIVE)
      throw new ForbiddenException("আপনার কর্মচারী অনুরোধ মালিকের অনুমোদনের অপেক্ষায় আছে");
    if (user.status === UserStatus.PENDING)
      throw new ForbiddenException({ code: "ACCOUNT_PENDING", message: "আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায় আছে" });
    const [permissions, menus] = await Promise.all([
      this.access.effectivePermissions(user), this.access.effectiveMenus(user),
    ]);
    return {
      id: user.id, phone: user.phone, email: user.email, role: user.role,
      shopId: user.businessId ?? undefined, sellerId: user.sellerId ?? undefined,
      isStaff: user.role === Role.EMPLOYEE,
      staffPermissions: (user.staffPermissions ?? undefined) as StaffPermission[] | undefined,
      permissions, menus,
    };
  }
}
