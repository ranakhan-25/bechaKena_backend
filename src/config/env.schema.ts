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

  // Database (PostgreSQL via Sequelize) — set the real values in `.env`.
  DB_HOST: z.string().min(1).default("localhost"),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_NAME: z.string().min(1).default("bechakena"),
  DB_USER: z.string().min(1).default("postgres"),
  DB_PASSWORD: z.string().default(""),
  DB_DIALECT: z.enum(["postgres"]).default("postgres"),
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

  JWT_ACCESS_SECRET: z.string().min(16, "JWT_ACCESS_SECRET must be at least 16 characters"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_SECRET: z.string().min(16, "JWT_REFRESH_SECRET must be at least 16 characters"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("30d"),
}).superRefine((env, ctx) => {
  // Production must never run with placeholder/dev values.
  if (env.NODE_ENV !== "production") {
    return;
  }
  if (!env.DB_PASSWORD || env.DB_PASSWORD.startsWith("change-me")) {
    ctx.addIssue({
      code: "custom",
      path: ["DB_PASSWORD"],
      message: "DB_PASSWORD must be set to the real database password in production",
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
