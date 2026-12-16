import type { ConfigService } from "@nestjs/config";
import type { SequelizeOptions } from "sequelize-typescript";

import type { Env } from "../config/env.schema";
import { databaseModels } from "./models";

/**
 * Single place that turns `.env` values into Sequelize options.
 * All database settings come from the environment — see `.env.example`.
 *
 * Conventions for every future model:
 * - table/column names are snake_case (`underscored: true`)
 * - `created_at` / `updated_at` timestamps on every table
 * - soft delete (`deleted_at`) instead of hard delete
 * - schema changes go through migrations; the app never calls
 *   `sequelize.sync()`, so production data is never altered implicitly
 */
export function buildSequelizeOptions(
  config: ConfigService<Env, true>,
): SequelizeOptions {
  const databaseUrl = config.get("DATABASE_URL", { infer: true });
  const parsed = databaseUrl ? new URL(databaseUrl) : null;
  const useSsl =
    config.get("DB_SSL", { infer: true }) ||
    parsed?.searchParams.get("sslmode") === "require";

  return {
    dialect: config.get("DB_DIALECT", { infer: true }),
    host: parsed ? parsed.hostname : config.get("DB_HOST", { infer: true }),
    port: parsed
      ? Number(parsed.port || 5432)
      : config.get("DB_PORT", { infer: true }),
    database: parsed
      ? parsed.pathname.replace(/^\//, "")
      : config.get("DB_NAME", { infer: true }),
    username: parsed
      ? decodeURIComponent(parsed.username)
      : config.get("DB_USER", { infer: true }),
    password: parsed
      ? decodeURIComponent(parsed.password)
      : config.get("DB_PASSWORD", { infer: true }),
    // SQL logging is development-only, even if DB_LOGGING=true in prod.
    logging:
      config.get("DB_LOGGING", { infer: true }) &&
      config.get("NODE_ENV", { infer: true }) === "development"
        ? console.log
        : false,
    models: databaseModels,
    define: {
      underscored: true,
      timestamps: true,
      paranoid: true,
    },
    pool: {
      max: 10,
      min: 0,
      acquire: 30_000,
      idle: 10_000,
    },
    dialectOptions: {
      connectionTimeoutMillis: 5_000,
      ...(useSsl ? { ssl: { require: true, rejectUnauthorized: false } } : {}),
    },
  };
}
