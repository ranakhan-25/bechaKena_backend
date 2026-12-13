import {
  Global,
  Logger,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Sequelize } from "sequelize-typescript";

import type { Env } from "../config/env.schema";
import { buildSequelizeOptions } from "./database.config";

/**
 * Global database module (Sequelize + PostgreSQL).
 *
 * The connection is lazy: the API starts even if PostgreSQL is not up
 * yet, logs a warning, and `GET /api/v1/health` reports the real
 * database state (`"database": "up" | "down"`). Once the database is
 * reachable, queries work without restarting the API.
 *
 * Feature modules do not configure their own connections; they import
 * `SequelizeModule.forFeature([TheirModel])` from `@nestjs/sequelize`
 * (its default connection token is this `Sequelize` instance) and the
 * models themselves live in `src/database/models/`.
 */
@Global()
@Module({
  providers: [
    {
      provide: Sequelize,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new Sequelize(buildSequelizeOptions(config)),
    },
  ],
  exports: [Sequelize],
})
export class DatabaseModule implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(private readonly sequelize: Sequelize) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.sequelize.authenticate();
      this.logger.log("Database connection established");
    } catch {
      this.logger.warn(
        "Database is not reachable yet — API is up, health will report " +
          'database: "down" until PostgreSQL is available (check DB_* in .env)',
      );
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.sequelize.close();
  }
}
