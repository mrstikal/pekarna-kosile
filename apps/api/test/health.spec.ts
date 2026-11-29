import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ClockService } from '../src/common/clock.service';
import { createTestApp } from './helpers/app';

describe('health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns status ok', async () => {
    const response = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(response.body).toEqual({ status: 'ok', db: 'ok' });
  });

  it('honours the clock override', () => {
    const clock = app.get(ClockService);
    clock.setOverride(new Date('2026-12-01T08:30:00Z'));
    expect(clock.now().toISOString()).toBe('2026-12-01T08:30:00.000Z');

    clock.setOverride(null);
    expect(Math.abs(clock.now().getTime() - Date.now())).toBeLessThan(5000);
  });
});
