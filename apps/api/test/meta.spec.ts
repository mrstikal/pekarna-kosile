import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ClockService } from '../src/common/clock.service';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant } from './helpers/fixtures';
import { createTestApp } from './helpers/app';

describe('meta', () => {
  const db = getTestDb();
  let app: INestApplication;
  let slug: string;

  beforeAll(async () => {
    app = await createTestApp();
    const tenant = await createBareTenant(db);
    slug = tenant.slug;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('returns the business clock, slots and waves', async () => {
    app.get(ClockService).setOverride(new Date('2026-12-01T08:30:00Z'));
    const response = await request(app.getHttpServer()).get(`/api/t/${slug}/meta`).expect(200);
    expect(response.body.now).toEqual({ date: '2026-12-01', minute: 570 });
    expect(response.body.slots).toHaveLength(4);
    expect(response.body.waves).toHaveLength(3);
    expect(response.body.waves[0].code).toBe('RANNI');
    expect(response.body.demoMode).toBe(false);
    expect(response.body.settings.openingMinute).toBe(420);
    expect(response.body.settings.timezone).toBeUndefined();
    expect(response.body.settings.openWeekdays).toBeUndefined();
  });

  it('returns 404 for an unknown tenant', async () => {
    const response = await request(app.getHttpServer()).get('/api/t/neexistuje/meta').expect(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
