import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ClockService } from '../src/common/clock.service';
import { login } from './helpers/auth';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant, insertOperationsFixture } from './helpers/fixtures';
import { createTestApp } from './helpers/app';

describe('operations and calendar', () => {
  const db = getTestDb();
  let app: INestApplication;
  let slug: string;
  let ownerCookie: string;
  let staffCookie: string;
  let waveId: string;
  let slotIds: string[];

  const settingsBody = {
    timezone: 'Europe/Prague',
    openWeekdays: [1, 2, 3, 4, 5, 6],
    openingMinute: 420,
    closingMinute: 900,
    planCutoffMinute: 960,
    orderReminderMinute: 1020,
    orderDeadlineMinute: 1080,
    prepWindowStartMinute: 750,
    prepWindowEndMinute: 900,
    sameDayLeadMinutes: 60,
    noShowGraceMinutes: 30,
    noShowBlockThreshold: 3,
    noShowWindowDays: 90,
    horizonDays: 14,
    seasonalHorizonDays: 30,
    onlineMaxLineQty: 30,
    onlineMaxTotalQty: 60,
    walkinSafetyPermille: 50,
    laborEfficiencyPermille: 850,
    targetMarginPermille: 200,
    supplierName: 'Dodavatel',
    supplierEmail: 'dodavatel@example.cz',
    contactPhone: '+420 601 100 100',
    address: 'Pekařská 1',
  };

  beforeAll(async () => {
    app = await createTestApp();
    const tenant = await createBareTenant(db, {
      users: [
        { email: 'owner@ops.example', role: 'OWNER', displayName: 'Majitel' },
        { email: 'staff@ops.example', role: 'STAFF', displayName: 'Prodavačka' },
      ],
    });
    slug = tenant.slug;
    await insertOperationsFixture(db, tenant.tenant.id);
    waveId = tenant.waves.find((wave) => wave.code === 'RANNI')!.id;
    slotIds = tenant.slots.map((slot) => slot.id);
    app.get(ClockService).setOverride(new Date('2026-12-01T09:30:00+01:00'));
    ownerCookie = await login(app, slug, 'owner@ops.example', 'Test1234!');
    staffCookie = await login(app, slug, 'staff@ops.example', 'Test1234!');
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('updates the settings and reads them back', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/settings`)
      .set('Cookie', ownerCookie)
      .send({ ...settingsBody, closingMinute: 840, supplierName: 'Nový dodavatel' });
    expect(response.status).toBe(200);
    expect(response.body.settings.closingMinute).toBe(840);
    expect(response.body.settings.supplierName).toBe('Nový dodavatel');

    const operations = await request(app.getHttpServer())
      .get(`/api/t/${slug}/operations`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(operations.body.settings.closingMinute).toBe(840);
    expect(operations.body.waves).toHaveLength(3);
  });

  it('rejects a target margin of 100 percent', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/settings`)
      .set('Cookie', ownerCookie)
      .send({ ...settingsBody, targetMarginPermille: 1000 })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a zero capacity for an oven or fryer', async () => {
    const operations = await request(app.getHttpServer())
      .get(`/api/t/${slug}/operations`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const oven = operations.body.resources.find((resource: { kind: string }) => resource.kind === 'OVEN');
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/resources/${oven.id}`)
      .set('Cookie', ownerCookie)
      .send({
        name: oven.name,
        capacityUnits: 0,
        cycleMinutes: oven.cycleMinutes,
        efficiencyPermille: oven.efficiencyPermille,
        note: oven.note,
      })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].path).toBe('capacityUnits');
  });

  it('rejects a wave whose oven start is after its ready time', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/waves/${waveId}`)
      .set('Cookie', ownerCookie)
      .send({ name: 'Ranní', startMinute: 210, ovenStartMinute: 500, readyMinute: 405 })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a payload that repeats one slot id', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/slots`)
      .set('Cookie', ownerCookie)
      .send({
        slots: [
          { id: slotIds[0], startMinute: 420, endMinute: 540 },
          { id: slotIds[0], startMinute: 420, endMinute: 540 },
        ],
      })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects overlapping pickup slots even in a partial payload', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/slots`)
      .set('Cookie', ownerCookie)
      .send({
        slots: [{ id: slotIds[0], startMinute: 500, endMinute: 600 }],
      })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('accepts a partial slot update that keeps the windows ordered', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/slots`)
      .set('Cookie', ownerCookie)
      .send({
        slots: [{ id: slotIds[3], startMinute: 800, endMinute: 900 }],
      })
      .expect(200);
    const last = response.body.slots.find((slot: { id: string }) => slot.id === slotIds[3]);
    expect(last).toMatchObject({ startMinute: 800, endMinute: 900 });
  });

  it('rejects an invalid time zone without breaking the tenant', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/settings`)
      .set('Cookie', ownerCookie)
      .send({ ...settingsBody, timezone: 'Europe/Prague2' })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    await request(app.getHttpServer())
      .get(`/api/t/${slug}/meta`)
      .set('Cookie', ownerCookie)
      .expect(200);
  });

  it('rejects overlapping pickup slots', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/slots`)
      .set('Cookie', ownerCookie)
      .send({
        slots: [
          { id: slotIds[0], startMinute: 420, endMinute: 600 },
          { id: slotIds[1], startMinute: 500, endMinute: 660 },
        ],
      })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('replaces the shifts', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/t/${slug}/shifts`)
      .set('Cookie', ownerCookie)
      .send({
        shifts: [
          { weekday: 1, startMinute: 210, endMinute: 660, bakers: 2 },
          { weekday: 2, startMinute: 210, endMinute: 660, bakers: 3 },
        ],
      })
      .expect(200);
    expect(response.body.shifts).toHaveLength(2);
    expect(response.body.shifts.find((shift: { weekday: number }) => shift.weekday === 2).bakers).toBe(3);
  });

  it('adds a calendar exception and reflects it in the calendar', async () => {
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/calendar-exceptions`)
      .set('Cookie', ownerCookie)
      .send({ date: '2026-12-09', isOpen: false, note: 'Sanitární den' })
      .expect(201);

    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/calendar?from=2026-12-01&to=2026-12-31`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const byDate = new Map(
      response.body.map((day: { date: string }) => [day.date, day]),
    ) as Map<string, { isOpen: boolean; reason: string | null; note: string | null }>;
    expect(byDate.get('2026-12-09')).toMatchObject({ isOpen: false, reason: 'EXCEPTION', note: 'Sanitární den' });
    expect(byDate.get('2026-12-24')).toMatchObject({ isOpen: false, reason: 'HOLIDAY' });
    expect(byDate.get('2026-12-06')).toMatchObject({ isOpen: false, reason: 'WEEKDAY' });
  });

  it('deletes the calendar exception', async () => {
    await request(app.getHttpServer())
      .delete(`/api/t/${slug}/calendar-exceptions/2026-12-09`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(200);

    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/calendar?from=2026-12-09&to=2026-12-09`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.body[0]).toMatchObject({ date: '2026-12-09', isOpen: true });
  });

  it('returns seasonalHorizonDays + 1 public days starting today', async () => {
    const response = await request(app.getHttpServer()).get(`/api/t/${slug}/public/days`).expect(200);
    expect(response.body).toHaveLength(31);
    expect(response.body[0].date).toBe('2026-12-01');
  });

  it('forbids a STAFF user on PUT endpoints but allows the calendar', async () => {
    await request(app.getHttpServer())
      .put(`/api/t/${slug}/settings`)
      .set('Cookie', staffCookie)
      .send(settingsBody)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/t/${slug}/calendar?from=2026-12-01&to=2026-12-02`)
      .set('Cookie', staffCookie)
      .expect(200);
  });
});
