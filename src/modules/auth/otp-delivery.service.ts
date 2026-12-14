import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as nodemailer from "nodemailer";
import type { Env } from "../../config/env.schema";

/**
 * OTP delivery abstraction. Email via SMTP (MAIL_* env).
 * SMS provider is not chosen yet: set SMS_API_URL/SMS_API_KEY when
 * chosen (POST {to,message,senderId} with Bearer key — adapt here).
 * Development fallback logs the code on the SERVER console only;
 * the code is never returned in an API response, in any mode.
 */
@Injectable()
export class OtpDeliveryService {
  private readonly logger = new Logger(OtpDeliveryService.name);
  constructor(private readonly config: ConfigService<Env, true>) {}

  private get isProd(): boolean { return this.config.get("NODE_ENV", { infer: true }) === "production"; }
  mailConfigured(): boolean { return Boolean(this.config.get("MAIL_HOST", { infer: true }) && this.config.get("MAIL_USER", { infer: true })); }
  smsConfigured(): boolean { return Boolean(this.config.get("SMS_API_URL", { infer: true }) && this.config.get("SMS_API_KEY", { infer: true })); }

  assertCanDeliver(channel: "email" | "phone"): void {
    if (!this.isProd) return;
    if (channel === "email" && !this.mailConfigured())
      throw new ServiceUnavailableException("ইমেইল পাঠানোর সেটিংস এখনো করা হয়নি, পরে আবার চেষ্টা করুন");
    if (channel === "phone" && !this.smsConfigured())
      throw new ServiceUnavailableException("SMS পাঠানোর সেটিংস এখনো করা হয়নি, পরে আবার চেষ্টা করুন");
  }

  /**
   * Admin message delivery (complaint messaging, 2026-12-14):
   * honest result per channel — not_configured when mail/SMS
   * env is missing (never a fake success, no dev-log fallback).
   */
  async sendMessage(
    target: string, channel: "email" | "phone", subject: string, body: string,
  ): Promise<{ status: "sent" | "not_configured" | "failed"; error: string | null }> {
    try {
      if (channel === "email") {
        if (!this.mailConfigured()) return { status: "not_configured", error: "MAIL_* সেটিংস করা নেই" };
        const transporter = nodemailer.createTransport({
          host: this.config.get("MAIL_HOST", { infer: true }),
          port: this.config.get("MAIL_PORT", { infer: true }),
          secure: this.config.get("MAIL_PORT", { infer: true }) === 465,
          auth: { user: this.config.get("MAIL_USER", { infer: true }), pass: this.config.get("MAIL_PASSWORD", { infer: true }) },
        });
        await transporter.sendMail({
          from: this.config.get("MAIL_FROM", { infer: true }) || this.config.get("MAIL_USER", { infer: true }),
          to: target, subject, text: body,
        });
        return { status: "sent", error: null };
      }
      if (!this.smsConfigured()) return { status: "not_configured", error: "SMS_* সেটিংস করা নেই" };
      const res = await fetch(this.config.get("SMS_API_URL", { infer: true }), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.config.get("SMS_API_KEY", { infer: true })}` },
        body: JSON.stringify({ to: target, message: body, senderId: this.config.get("SMS_SENDER_ID", { infer: true }) }),
      });
      if (!res.ok) return { status: "failed", error: `SMS provider HTTP ${res.status}` };
      return { status: "sent", error: null };
    } catch (e) {
      return { status: "failed", error: e instanceof Error ? e.message : "পাঠানো যায়নি" };
    }
  }

  async send(target: string, channel: "email" | "phone", code: string): Promise<void> {
    this.assertCanDeliver(channel);
    const message = `বেচাকেনা যাচাইকরণ কোড: ${code}। কোডটি কারো সাথে শেয়ার করবেন না।`;
    if (channel === "email" && this.mailConfigured()) {
      const transporter = nodemailer.createTransport({
        host: this.config.get("MAIL_HOST", { infer: true }),
        port: this.config.get("MAIL_PORT", { infer: true }),
        secure: this.config.get("MAIL_PORT", { infer: true }) === 465,
        auth: { user: this.config.get("MAIL_USER", { infer: true }), pass: this.config.get("MAIL_PASSWORD", { infer: true }) },
      });
      await transporter.sendMail({
        from: this.config.get("MAIL_FROM", { infer: true }) || this.config.get("MAIL_USER", { infer: true }),
        to: target, subject: "বেচাকেনা — যাচাইকরণ কোড", text: message,
      });
      return;
    }
    if (channel === "phone" && this.smsConfigured()) {
      const res = await fetch(this.config.get("SMS_API_URL", { infer: true }), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.config.get("SMS_API_KEY", { infer: true })}` },
        body: JSON.stringify({ to: target, message, senderId: this.config.get("SMS_SENDER_ID", { infer: true }) }),
      });
      if (!res.ok) throw new ServiceUnavailableException("OTP পাঠানো যায়নি, আবার চেষ্টা করুন");
      return;
    }
    // Development fallback: server console only.
    if (!this.isProd && this.config.get("OTP_DEV_LOG", { infer: true })) {
      this.logger.warn(`[DEV OTP] ${channel} -> ${target}: ${code}`);
      return;
    }
    throw new ServiceUnavailableException("OTP পাঠানো যায়নি, আবার চেষ্টা করুন");
  }
}
