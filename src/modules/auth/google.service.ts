import { Injectable, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import type { Env } from "../../config/env.schema";
import { Role } from "../../common/constants/roles";

/** Google OAuth 2.0 / OpenID Connect (user decision: NO Firebase Auth). */
@Injectable()
export class GoogleService {
  constructor(private readonly config: ConfigService<Env, true>, private readonly jwt: JwtService) {}
  configured(): boolean {
    return Boolean(this.config.get("GOOGLE_CLIENT_ID", { infer: true }) && this.config.get("GOOGLE_CLIENT_SECRET", { infer: true }));
  }
  async authUrl(role: Role): Promise<string> {
    if (!this.configured()) throw new ServiceUnavailableException("Google লগইন এখনো সেটআপ করা হয়নি");
    const state = await this.jwt.signAsync({ role, purpose: "google_oauth" },
      { secret: this.config.get("JWT_ACCESS_SECRET", { infer: true }), expiresIn: 600 });
    const params = new URLSearchParams({
      client_id: this.config.get("GOOGLE_CLIENT_ID", { infer: true }),
      redirect_uri: this.config.get("GOOGLE_CALLBACK_URL", { infer: true }),
      response_type: "code", scope: "openid email profile", state,
      access_type: "online", prompt: "select_account",
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }
  async handleCallback(code: string, state: string): Promise<{ role: Role; profile: { googleId: string; email: string; name: string; imageUrl: string | null } }> {
    if (!this.configured()) throw new ServiceUnavailableException("Google লগইন এখনো সেটআপ করা হয়নি");
    let role: Role;
    try {
      const payload = await this.jwt.verifyAsync<{ role: Role; purpose: string }>(state,
        { secret: this.config.get("JWT_ACCESS_SECRET", { infer: true }) });
      if (payload.purpose !== "google_oauth" || !Object.values(Role).includes(payload.role)) throw new Error("bad state");
      role = payload.role;
    } catch { throw new UnauthorizedException("Google লগইনের অনুরোধ মেয়াদোত্তীর্ণ, আবার চেষ্টা করুন"); }
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: this.config.get("GOOGLE_CLIENT_ID", { infer: true }),
        client_secret: this.config.get("GOOGLE_CLIENT_SECRET", { infer: true }),
        redirect_uri: this.config.get("GOOGLE_CALLBACK_URL", { infer: true }),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) throw new UnauthorizedException("Google যাচাই ব্যর্থ হয়েছে");
    const token = (await tokenRes.json()) as { access_token?: string };
    if (!token.access_token) throw new UnauthorizedException("Google যাচাই ব্যর্থ হয়েছে");
    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    if (!infoRes.ok) throw new UnauthorizedException("Google তথ্য পাওয়া যায়নি");
    const info = (await infoRes.json()) as { sub: string; email: string; email_verified?: boolean; name?: string; picture?: string };
    if (!info.sub || !info.email || info.email_verified === false)
      throw new UnauthorizedException("Google ইমেইল যাচাই করা যায়নি");
    return { role, profile: { googleId: info.sub, email: info.email, name: info.name ?? "", imageUrl: info.picture ?? null } };
  }
}
