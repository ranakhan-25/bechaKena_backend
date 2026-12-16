import { describe, expect, it, jest } from "@jest/globals";
import { BadRequestException } from "@nestjs/common";
import { OtpPurpose } from "../../database/models/otp-code.model";
import { OtpService } from "./otp.service";

function makeOtp(record: Record<string, unknown> | null) {
  const config = { get: (k: string) => ({ OTP_LENGTH: 6, OTP_EXPIRES_SECONDS: 300, OTP_MAX_ATTEMPTS: 5, OTP_RESEND_COOLDOWN_SECONDS: 60 })[k] };
  const delivery = { assertCanDeliver: jest.fn(), send: jest.fn(async () => undefined) };
  const otps = {
    findOne: jest.fn(async () => record),
    update: jest.fn(async () => [1]),
    create: jest.fn(async (v: object) => ({ ...v, update: jest.fn(async () => undefined) })),
  };
  return { svc: Reflect.construct(OtpService, [config, delivery, otps]) as OtpService, otps, delivery };
}

describe("OtpService", () => {
  it("expired/missing code is rejected", async () => {
    const { svc } = makeOtp(null);
    await expect(svc.verify({ target: "01712345678", purpose: OtpPurpose.LOGIN, role: "CUSTOMER", code: "123456" }))
      .rejects.toBeInstanceOf(BadRequestException);
  });
  it("too many attempts consumes the code", async () => {
    const record = { attempts: 5, codeHash: "x", update: jest.fn(async () => undefined) };
    const { svc } = makeOtp(record);
    await expect(svc.verify({ target: "01712345678", purpose: OtpPurpose.LOGIN, role: "CUSTOMER", code: "123456" }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(record.update).toHaveBeenCalled();
  });
  it("issue sends via delivery and never returns the code", async () => {
    const { svc, delivery } = makeOtp(null);
    const out = await svc.issue({ target: "01712345678", channel: "phone", purpose: OtpPurpose.LOGIN, role: "CUSTOMER" });
    expect(out).toEqual({ resendAfterSeconds: 60 });
    expect(delivery.send).toHaveBeenCalled();
    expect(JSON.stringify(out)).not.toMatch(/\d{6}/);
  });
});
