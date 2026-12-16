import { Injectable, Optional } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';

export interface HealthStatus {
  status: 'ok';
  service: string;
  database: 'up' | 'down';
  timestamp: string;
}

const DB_CHECK_TIMEOUT_MS = 2_000;

@Injectable()
export class HealthService {
  constructor(@Optional() private readonly sequelize?: Sequelize) {}

  async check(): Promise<HealthStatus> {
    return {
      status: 'ok',
      service: 'bechakena-backend',
      database: (await this.isDatabaseUp()) ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Real connection check (no fake status): the API stays up and reports
   * `database: "down"` when PostgreSQL is unreachable, instead of crashing.
   */
  private async isDatabaseUp(): Promise<boolean> {
    if (!this.sequelize) {
      return false;
    }
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.sequelize.authenticate(),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Database check timed out')),
            DB_CHECK_TIMEOUT_MS,
          );
        }),
      ]);
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}
