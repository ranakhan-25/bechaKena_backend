import { createHash, randomInt, timingSafeEqual } from "crypto";
import { BadRequestException, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import type { Env } from "../../config/env.schema";
import { OtpCode, OtpPurpose } from "../../database/models/otp-code.model";
import { OtpDeliveryService } from "./otp-delivery.service";

export interface OtpIssue { resendAfterSeconds: number }

@Injectable()
export class OtpService {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly delivery: OtpDeliveryService,
    @InjectModel(OtpCode) private readonly otps: typeof OtpCode,
  ) {}

  private hash(code: string, target: string, purpose: string): string {
    return createHash("sha256").update(`${target}:${purpose}:${code}`).digest("hex");
  }

  async issue(opts: { target: string; channel: "email" | "phone"; purpose: OtpPurpose; role?: string | null; userId?: string | null; joinRequestId?: string | null }): Promise<OtpIssue> {
    this.delivery.assertCanDeliver(opts.channel);
    const cooldown = this.config.get("OTP_RESEND_COOLDOWN_SECONDS", { infer: true });
    const last = await this.otps.findOne({
      where: { target: opts.target, purpose: opts.purpose, role: opts.role ?? null },
      order: [["createdAt", "DESC"]],
    });
    if (last && cooldown > 0) {
      const elapsed = (Date.now() - new Date(last.get("createdAt") as Date).getTime()) / 1000;
      if (elapsed < cooldown) {
        throw new HttpException(`অনুগ্রহ করে ${Math.ceil(cooldown - elapsed)} সেকেন্ড পরে আবার কোড চান`, HttpStatus.TOO_MANY_REQUESTS);
      }
    }
    const length = this.config.get("OTP_LENGTH", { infer: true });
    const code = String(randomInt(0, 10 ** length)).padStart(length, "0");
    await this.otps.update({ consumedAt: new Date() }, {
      where: { target: opts.target, purpose: opts.purpose, role: opts.role ?? null, consumedAt: null },
    });
    const record = await this.otps.create({
      target: opts.target, channel: opts.channel, purpose: opts.purpose,
      role: opts.role ?? null, codeHash: this.hash(code, opts.target, opts.purpose),
      userId: opts.userId ?? null, joinRequestId: opts.joinRequestId ?? null,
      expiresAt: new Date(Date.now() + this.config.get("OTP_EXPIRES_SECONDS", { infer: true }) * 1000),
      attempts: 0,
    } as never);
    try {
      await this.delivery.send(opts.target, opts.channel, code);
    } catch (e) {
      await record.update({ consumedAt: new Date() });
      throw e;
    }
    return { resendAfterSeconds: cooldown };
  }

  /** Verify and consume; returns the record (carries userId/joinRequestId). */
  async verify(opts: { target: string; purpose: OtpPurpose; role?: string | null; code: string }): Promise<OtpCode> {
    const record = await this.otps.findOne({
      where: { target: opts.target, purpose: opts.purpose, role: opts.role ?? null, consumedAt: null, expiresAt: { [Op.gt]: new Date() } },
      order: [["createdAt", "DESC"]],
    });
    if (!record) throw new BadRequestException("কোডের মেয়াদ শেষ বা কোড পাওয়া যায়নি, নতুন কোড চান");
    const max = this.config.get("OTP_MAX_ATTEMPTS", { infer: true });
    if (record.attempts >= max) {
      await record.update({ consumedAt: new Date() });
      throw new BadRequestException("অনেকবার ভুল কোড দেওয়া হয়েছে, নতুন কোড চান");
    }
    const expected = Buffer.from(record.codeHash);
    const actual = Buffer.from(this.hash(opts.code.trim(), opts.target, opts.purpose));
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      await record.update({ attempts: record.attempts + 1 });
      throw new BadRequestException("ভুল কোড দেওয়া হয়েছে");
    }
    await record.update({ consumedAt: new Date() });
    return record;
  }
}
