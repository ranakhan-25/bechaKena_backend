import { z } from "zod";

/**
 * Environment validation. The server refuses to start with invalid env,
 * so misconfiguration fails loudly instead of at first request.
 *
 * Every configuration value and secret lives in the backend `.env` file
 * (see `.env.example` for the full list of keys). Nothing is hardcoded.
 */
export const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),

  // Database (PostgreSQL via Sequelize) — set the real values in `.env` or DATABASE_URL.
  DATABASE_URL: z.string().default(""),
  DB_HOST: z.string().min(1).default("localhost"),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_NAME: z.string().min(1).default("bechakena"),
  DB_USER: z.string().min(1).default("postgres"),
  DB_PASSWORD: z.string().default(""),
  DB_DIALECT: z.enum(["postgres"]).default("postgres"),
  DB_SSL: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  DB_LOGGING: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  // Mail (used when the mail feature is built; placeholders for now).
  MAIL_HOST: z.string().default(""),
  MAIL_PORT: z.coerce.number().int().positive().default(587),
  MAIL_USER: z.string().default(""),
  MAIL_PASSWORD: z.string().default(""),
  MAIL_FROM: z.string().default(""),
  ADMIN_NOTIFICATION_EMAIL: z.string().default(""),

  JWT_ACCESS_SECRET: z.string().min(16, "JWT_ACCESS_SECRET must be at least 16 characters"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_SECRET: z.string().min(16, "JWT_REFRESH_SECRET must be at least 16 characters"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("30d"),

  // Frontend + cookies (auth tokens live ONLY in httpOnly cookies).
  FRONTEND_URL: z.string().default("http://localhost:3000"),
  PUBLIC_BASE_URL: z.string().default("http://localhost:5000"),
  COOKIE_SECURE: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  COOKIE_DOMAIN: z.string().default(""),
  ACCESS_TOKEN_COOKIE: z.string().default("access_token"),
  REFRESH_TOKEN_COOKIE: z.string().default("refresh_token"),
  ACCESS_TOKEN_MAX_AGE_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_MAX_AGE_SECONDS: z.coerce.number().int().positive().default(2592000),

  // Google OAuth 2.0 / OpenID Connect (NO Firebase Auth).
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  GOOGLE_CALLBACK_URL: z.string().default("http://localhost:5000/api/v1/auth/google/callback"),

  // Admin registration protection: in production a secret is required;
  // ALLOW_ADMIN_REGISTER=true only for local checking.
  ADMIN_REGISTER_SECRET: z.string().default(""),
  ALLOW_ADMIN_REGISTER: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),

  // OTP
  OTP_LENGTH: z.coerce.number().int().min(4).max(8).default(6),
  OTP_EXPIRES_SECONDS: z.coerce.number().int().positive().default(300),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().nonnegative().default(60),
  // Dev only: log OTP to server console. NEVER returns OTP in a response.
  OTP_DEV_LOG: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),

  // SMS provider (not chosen yet): abstract sender; fill when chosen.
  SMS_API_URL: z.string().default(""),
  SMS_API_KEY: z.string().default(""),
  SMS_SENDER_ID: z.string().default(""),

  // Uploads (local disk for now; use object storage in production).
  UPLOAD_DIR: z.string().default("uploads"),

  // SSLCommerz hosted checkout (user decision, 2026-12-16).
  // Sandbox is ON by default; with no store credentials the
  // official sandbox test store is used (UI shows "Test mode").
  // Live: set own SSLCOMMERZ_STORE_ID/PASSWORD + IS_SANDBOX=false.
  SSLCOMMERZ_STORE_ID: z.string().default(""),
  SSLCOMMERZ_STORE_PASSWORD: z.string().default(""),
  SSLCOMMERZ_IS_SANDBOX: z.enum(["true", "false"]).default("true")
    .transform((v) => v === "true"),
  // Public backend URL for SSLCommerz success/fail/cancel/IPN
  // callbacks (live domain in production; localhost gets no IPN).
  BACKEND_PUBLIC_URL: z.string().default(""),
}).superRefine((env, ctx) => {
  // Production must never run with placeholder/dev values.
  if (env.NODE_ENV !== "production") {
    return;
  }
  if (!env.DATABASE_URL && (!env.DB_PASSWORD || env.DB_PASSWORD.startsWith("change-me"))) {
    ctx.addIssue({
      code: "custom",
      path: ["DB_PASSWORD"],
      message: "DB_PASSWORD (or DATABASE_URL) must be set in production",
    });
  }
  for (const key of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"] as const) {
    if (env[key].startsWith("change-me") || env[key].length < 32) {
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: `${key} must be a long random secret (32+ characters) in production`,
      });
    }
  }
  if (!env.COOKIE_SECURE) {
    ctx.addIssue({ code: "custom", path: ["COOKIE_SECURE"], message: "COOKIE_SECURE must be true in production (HTTPS)" });
  }
  if (env.ALLOW_ADMIN_REGISTER) {
    ctx.addIssue({ code: "custom", path: ["ALLOW_ADMIN_REGISTER"], message: "ALLOW_ADMIN_REGISTER must be false in production; use ADMIN_REGISTER_SECRET" });
  }
  if (env.CORS_ORIGINS.includes("localhost")) {
    ctx.addIssue({
      code: "custom",
      path: ["CORS_ORIGINS"],
      message: "CORS_ORIGINS must list the real frontend origin(s) in production, not localhost",
    });
  }
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  return parsed.data;
}
