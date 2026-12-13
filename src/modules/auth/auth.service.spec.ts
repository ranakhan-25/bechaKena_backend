import { describe, expect, it, jest } from "@jest/globals";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import { Role } from "../../common/constants/roles";
import { UserStatus } from "../../database/models/user.model";
import { AuthService } from "./auth.service";

function makeService(overrides: Record<string, unknown> = {}) {
  const deps: Record<string, unknown> = {
    config: { get: (k: string) => ({ NODE_ENV: "development", ALLOW_ADMIN_REGISTER: false, ADMIN_REGISTER_SECRET: "", OTP_RESEND_COOLDOWN_SECONDS: 60, PUBLIC_BASE_URL: "http://localhost:5000" })[k] },
    sequelize: { transaction: async (fn: (t: unknown) => unknown) => fn({}) },
    tokens: { issueCookies: jest.fn(async () => undefined), revokeAll: jest.fn(async () => undefined) },
    otp: { issue: jest.fn(async () => ({ resendAfterSeconds: 60 })), verify: jest.fn() },
    delivery: { assertCanDeliver: jest.fn() },
    users: { findOne: jest.fn(async () => null), findByPk: jest.fn(async () => null), create: jest.fn(async (v: object) => ({ id: "u1", ...v })) },
    businesses: { findOne: jest.fn(async () => null), create: jest.fn() },
    joins: { findOne: jest.fn(async () => null), create: jest.fn() },
    notifications: { create: jest.fn() },
    ...overrides,
  };
  const svc = Reflect.construct(AuthService, [deps.config, deps.sequelize, deps.tokens, deps.otp, deps.delivery, deps.users, deps.businesses, deps.joins, deps.notifications]) as AuthService;
  return { svc, deps };
}
const res = {} as never; const req = { headers: {} } as never;

describe("AuthService core rules", () => {
  it("per-role uniqueness: same email in same role conflicts", async () => {
    const { svc } = makeService({ users: { findOne: jest.fn(async () => ({ id: "x" })), create: jest.fn() } });
    await expect(svc.register(
      { name: "Test", phone: "01712345678", email: "a@b.com", password: "secret1", role: Role.CUSTOMER },
      {}, res, req,
    )).rejects.toBeInstanceOf(ConflictException);
  });

  it("employee pending approval cannot login", async () => {
    const bcrypt = await import("bcryptjs");
    const hash = await bcrypt.hash("secret1", 4);
    const { svc } = makeService({ users: { findOne: jest.fn(async () => ({
      id: "e1", name: "Emp", email: "e@b.com", phone: "01712345678", passwordHash: hash,
      role: Role.EMPLOYEE, status: UserStatus.PENDING_APPROVAL,
    })) } });
    await expect(svc.login({ identifier: "e@b.com", password: "secret1", role: Role.EMPLOYEE }, res, req))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it("employee rejected cannot login", async () => {
    const bcrypt = await import("bcryptjs");
    const hash = await bcrypt.hash("secret1", 4);
    const { svc } = makeService({ users: { findOne: jest.fn(async () => ({
      id: "e1", name: "Emp", email: "e@b.com", phone: "01712345678", passwordHash: hash,
      role: Role.EMPLOYEE, status: UserStatus.REJECTED,
    })) } });
    await expect(svc.login({ identifier: "01712345678", password: "secret1", role: Role.EMPLOYEE }, res, req))
      .rejects.toBeInstanceOf(ForbiddenException);
  });
});
