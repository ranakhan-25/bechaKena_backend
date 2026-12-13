import { HealthService } from './health.service';

describe('HealthService', () => {
  it('reports ok status with a timestamp', () => {
    const service = new HealthService();
    const result = service.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('bechakena-backend');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });
});
