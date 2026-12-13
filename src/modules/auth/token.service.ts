import { createHash, randomUUID } from "crypto";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectModel } from "@nestjs/sequelize";
import type { CookieOptions, Request, Response } from "express";
import type { Env } from "../../config/env.schema";
import { RefreshToken } from "../../database/models/refresh-token.model";
import { User } from "../../database/models/user.model";

/**
 * Tokens live ONLY in httpOnly cookies (user rule, 2026-12-13).
 * Access JWT: short-lived. Refresh JWT: long-lived, rotated on every
 * use, only its SHA-256 hash is stored, revoked on logout/reuse.
 * Token values are never returned in a response body.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    @InjectModel(RefreshToken) private readonly refreshTokens: typeof RefreshToken,
  ) {}

  private cookieOptions(maxAgeSeconds: number): CookieOptions {
    const domain = this.config.get("COOKIE_DOMAIN", { infer: true });
    return {
      httpOnly: true,
      secure: this.config.get("COOKIE_SECURE", { infer: true }),
      sameSite: this.config.get("COOKIE_SAME_SITE", { infer: true }),
      path: "/",
      maxAge: maxAgeSeconds * 1000,
      ...(domain ? { domain } : {}),
    };
  }

  hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  async issueCookies(res: Response, user: User, req?: Request): Promise<void> {
    const accessMax = this.config.get("ACCESS_TOKEN_MAX_AGE_SECONDS", { infer: true });
    const refreshMax = this.config.get("REFRESH_TOKEN_MAX_AGE_SECONDS", { infer: true });
    const access = await this.jwt.signAsync(
      { sub: user.id, phone: user.phone, email: user.email, role: user.role, shopId: user.businessId ?? undefined, sellerId: user.sellerId ?? undefined, isStaff: user.role === "EMPLOYEE", staffPermissions: user.staffPermissions ?? undefined },
      { secret: this.config.get("JWT_ACCESS_SECRET", { infer: true }), expiresIn: accessMax },
    );
    const jti = randomUUID();
    const refresh = await this.jwt.signAsync(
      { sub: user.id, role: user.role, jti },
      { secret: this.config.get("JWT_REFRESH_SECRET", { infer: true }), expiresIn: refreshMax },
    );
    await this.refreshTokens.create({
      userId: user.id, tokenHash: this.hash(refresh),
      expiresAt: new Date(Date.now() + refreshMax * 1000),
      userAgent: req?.headers["user-agent"]?.slice(0, 255) ?? null,
      ip: req?.ip ?? null,
    } as never);
    res.cookie(this.config.get("ACCESS_TOKEN_COOKIE", { infer: true }), access, this.cookieOptions(accessMax));
    res.cookie(this.config.get("REFRESH_TOKEN_COOKIE", { infer: true }), refresh, this.cookieOptions(refreshMax));
  }

  clearCookies(res: Response): void {
    for (const key of ["ACCESS_TOKEN_COOKIE", "REFRESH_TOKEN_COOKIE"] as const) {
      res.clearCookie(this.config.get(key, { infer: true }), this.cookieOptions(0));
    }
  }

  readRefresh(req: Request): string | null {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    return cookies?.[this.config.get("REFRESH_TOKEN_COOKIE", { infer: true })] ?? null;
  }

  /** Verify + rotate: returns user id, revokes the presented token. */
  async rotate(req: Request): Promise<string> {
    const token = this.readRefresh(req);
    if (!token) throw new UnauthorizedException("সেশন শেষ হয়ে গেছে, আবার লগইন করুন");
    let payload: { sub: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: this.config.get("JWT_REFRESH_SECRET", { infer: true }) });
    } catch { throw new UnauthorizedException("সেশন শেষ হয়ে গেছে, আবার লগইন করুন"); }
    const record = await this.refreshTokens.findOne({ where: { tokenHash: this.hash(token) } });
    if (!record || record.revokedAt || record.expiresAt < new Date() || record.userId !== payload.sub) {
      // Reuse of a revoked token: revoke all sessions of that user.
      if (record?.revokedAt) await this.revokeAll(record.userId);
      throw new UnauthorizedException("সেশন শেষ হয়ে গেছে, আবার লগইন করুন");
    }
    await record.update({ revokedAt: new Date() });
    return payload.sub;
  }

  async revokePresented(req: Request): Promise<void> {
    const token = this.readRefresh(req);
    if (!token) return;
    await this.refreshTokens.update({ revokedAt: new Date() }, { where: { tokenHash: this.hash(token), revokedAt: null } });
  }

  async revokeAll(userId: string): Promise<void> {
    await this.refreshTokens.update({ revokedAt: new Date() }, { where: { userId, revokedAt: null } });
  }
}
