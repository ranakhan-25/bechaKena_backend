import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.schema";

/**
 * SSLCommerz hosted checkout (user decision, 2026-12-16), official
 * v4 APIs with native fetch — no package:
 *  - session create: POST /gwprocess/v4/api.php
 *  - order validation: GET /validator/api/validationserverAPI.php
 * Sandbox: https://sandbox.sslcommerz.com
 * Live:    https://securepay.sslcommerz.com
 *
 * Env: SSLCOMMERZ_STORE_ID / SSLCOMMERZ_STORE_PASSWORD /
 * SSLCOMMERZ_IS_SANDBOX (default true) / BACKEND_PUBLIC_URL.
 * While sandbox is on and no store credentials are set, the
 * official SSLCommerz sandbox TEST store is used so the gateway
 * page can be tested immediately — the UI labels this "Test mode"
 * and no real money moves. For live payments the merchant sets
 * their own store id/password in backend .env and
 * SSLCOMMERZ_IS_SANDBOX=false. Secrets never reach the frontend.
 */
@Injectable()
export class SslcommerzService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get isSandbox(): boolean {
    return this.config.get("SSLCOMMERZ_IS_SANDBOX", { infer: true });
  }

  /** True when the shared sandbox test store is in use. */
  get testMode(): boolean {
    return this.isSandbox &&
      !this.config.get("SSLCOMMERZ_STORE_ID", { infer: true });
  }

  get configured(): boolean {
    return this.testMode || Boolean(
      this.config.get("SSLCOMMERZ_STORE_ID", { infer: true }) &&
      this.config.get("SSLCOMMERZ_STORE_PASSWORD", { infer: true }),
    );
  }

  private get storeId(): string {
    return this.config.get("SSLCOMMERZ_STORE_ID", { infer: true }) ||
      (this.isSandbox ? "testbox" : "");
  }

  private get storePassword(): string {
    return this.config.get("SSLCOMMERZ_STORE_PASSWORD", { infer: true }) ||
      (this.isSandbox ? "qwerty" : "");
  }

  private get base(): string {
    return this.isSandbox
      ? "https://sandbox.sslcommerz.com"
      : "https://securepay.sslcommerz.com";
  }

  private get backendUrl(): string {
    return (this.config.get("BACKEND_PUBLIC_URL", { infer: true }) ||
      this.config.get("PUBLIC_BASE_URL", { infer: true })).replace(/\/$/, "");
  }

  private get frontendUrl(): string {
    return this.config.get("FRONTEND_URL", { infer: true }).replace(/\/$/, "");
  }

  /** Create a hosted-checkout session; returns GatewayPageURL. */
  async createSession(args: {
    orderId: string; amount: number; productName: string;
    customerName: string; customerEmail: string; customerPhone: string;
    customerAddress: string;
  }): Promise<{ gatewayUrl: string; tranId: string }> {
    const tranId = args.orderId;
    const body = new URLSearchParams({
      store_id: this.storeId,
      store_passwd: this.storePassword,
      total_amount: args.amount.toFixed(2),
      currency: "BDT",
      tran_id: tranId,
      success_url: `${this.backendUrl}/api/v1/orders/payment/sslcommerz/success`,
      fail_url: `${this.backendUrl}/api/v1/orders/payment/sslcommerz/fail`,
      cancel_url: `${this.backendUrl}/api/v1/orders/payment/sslcommerz/cancel`,
      ipn_url: `${this.backendUrl}/api/v1/orders/payment/sslcommerz/ipn`,
      shipping_method: "Courier",
      product_name: args.productName.slice(0, 100),
      product_category: "General",
      product_profile: "general",
      cus_name: args.customerName.slice(0, 100) || "Customer",
      cus_email: args.customerEmail || "customer@bechakena.com",
      cus_add1: args.customerAddress.slice(0, 100) || "Bangladesh",
      cus_city: "Dhaka",
      cus_country: "Bangladesh",
      cus_phone: args.customerPhone,
      ship_name: args.customerName.slice(0, 100) || "Customer",
      ship_add1: args.customerAddress.slice(0, 100) || "Bangladesh",
      ship_city: "Dhaka",
      ship_country: "Bangladesh",
      value_a: args.orderId,
    });
    let response: Response;
    try {
      response = await fetch(`${this.base}/gwprocess/v4/api.php`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new Error(
        "SSLCommerz গেটওয়ে থেকে সাড়া পাওয়া যাচ্ছে না — কিছুক্ষণ পর আবার চেষ্টা করুন বা manual bKash/Nagad ব্যবহার করুন",
      );
    }
    const data = (await response.json().catch(() => null)) as
      { status?: string; GatewayPageURL?: string; failedreason?: string } | null;
    if (!data?.GatewayPageURL)
      throw new Error(data?.failedreason || "SSLCommerz session তৈরি করা যায়নি");
    return { gatewayUrl: data.GatewayPageURL, tranId };
  }

  /**
   * Order Validation API — the redirect/IPN alone is never
   * trusted; only VALID/VALIDATED with matching amount, currency
   * and tran_id confirms the payment.
   */
  async validate(valId: string): Promise<{
    status: string; amount: number; currency: string; tranId: string;
    bankTranId: string | null; cardType: string | null;
  } | null> {
    const params = new URLSearchParams({
      val_id: valId,
      store_id: this.storeId,
      store_passwd: this.storePassword,
      format: "json",
    });
    const response = await fetch(
      `${this.base}/validator/api/validationserverAPI.php?${params.toString()}`,
      { signal: AbortSignal.timeout(20_000) },
    ).catch(() => null);
    if (!response) return null;
    const data = (await response.json().catch(() => null)) as Record<string, string> | null;
    if (!data?.status) return null;
    return {
      status: data.status,
      amount: Number(data.amount),
      currency: data.currency ?? "",
      tranId: data.tran_id ?? "",
      bankTranId: data.bank_tran_id ?? null,
      cardType: data.card_type ?? null,
    };
  }

  /** Where the browser lands after a callback. */
  frontendReturn(result: "success" | "fail" | "cancel", orderId: string): string {
    return `${this.frontendUrl}/dashboard/orders?payment=${result}&order=${orderId}`;
  }
}
