import { describe, expect, it, jest } from "@jest/globals";
import { TokenService } from "./token.service";

describe("TokenService cookies", () => {
  it("sets httpOnly access+refresh cookies, no token in body", async () => {
    const config = { get: (k: string) => ({
      ACCESS_TOKEN_MAX_AGE_SECONDS: 900, REFRESH_TOKEN_MAX_AGE_SECONDS: 2592000,
      JWT_ACCESS_SECRET: "a".repeat(32), JWT_REFRESH_SECRET: "b".repeat(32),
      ACCESS_TOKEN_COOKIE: "access_token", REFRESH_TOKEN_COOKIE: "refresh_token",
      COOKIE_SECURE: false, COOKIE_SAME_SITE: "lax", COOKIE_DOMAIN: "",
    })[k] };
    const jwt = { signAsync: jest.fn(async () => "signed-token") };
    const refreshTokens = { create: jest.fn(async (v: { tokenHash: string }) => ({ hash: v.tokenHash })) };
    const svc = Reflect.construct(TokenService, [jwt, config, refreshTokens]) as TokenService;
    const cookies: Array<[string, string, Record<string, unknown>]> = [];
    const res = { cookie: (n: string, v: string, o: Record<string, unknown>) => cookies.push([n, v, o]) };
    await svc.issueCookies(res as never, { id: "u1", phone: "01712345678", email: "a@b.com", role: "CUSTOMER" } as never, { headers: {} } as never);
    expect(cookies.map((c) => c[0])).toEqual(["access_token", "refresh_token"]);
    for (const [, , opts] of cookies) {
      expect(opts.httpOnly).toBe(true);
      expect(opts.sameSite).toBe("lax");
      expect(opts.path).toBe("/");
    }
    // Only the hash is stored.
    const stored = refreshTokens.create.mock.calls[0][0].tokenHash;
    expect(stored).not.toBe("signed-token");
    expect(stored).toHaveLength(64);
  });
});
