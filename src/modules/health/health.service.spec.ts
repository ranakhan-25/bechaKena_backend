import type { Sequelize } from 'sequelize-typescript';

import { HealthService } from './health.service';

function fakeSequelize(authenticate: () => Promise<void>): Sequelize {
  return { authenticate } as unknown as Sequelize;
}

describe('HealthService', () => {
  it('reports ok status with database up when the DB answers', async () => {
    const service = new HealthService(
      fakeSequelize(() => Promise.resolve()),
    );
    const result = await service.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('bechakena-backend');
    expect(result.database).toBe('up');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });

  it('still reports ok with database down when the DB is unreachable', async () => {
    const service = new HealthService(
      fakeSequelize(() => Promise.reject(new Error('ECONNREFUSED'))),
    );
    const result = await service.check();
    expect(result.status).toBe('ok');
    expect(result.database).toBe('down');
  });
});
