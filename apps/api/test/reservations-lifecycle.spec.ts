import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { and, eq } from 'drizzle-orm';
import { customers, products, reservationEvents, reservations } from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { CyclesService } from '../src/planning/cycles.service';
import { ReservationsService } from '../src/reservations/reservations.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';

describe('reservation lifecycle', () => {
  const db = getTestDb();
  let app: INestApplication;
  let clock: ClockService;
  let cycles: CyclesService;
  let service: ReservationsService;
  let slug: string;
  let tenantId: string;
  let ownerCookie: string;
  let customer1Cookie: string;
  let customer2Cookie: string;
  let customer1Id: string;
  let rohlikId: string;
  let slot7: string;
  let slot9: string;

  const at0930 = new Date('2026-12-01T09:30:00+01:00');
  const password = 'Kosile2026!';

  async function createPhone(date: string, slotId: string, quantity: number): Promise<string> {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations`)
      .set('Cookie', ownerCookie)
      .send({ customerId: customer1Id, date, slotId, lines: [{ productId: rohlikId, quantity }] })
      .expect(201);
    return response.body.id;
  }

  async function createOnline(date: string, slotId: string, quantity: number): Promise<string> {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/my/reservations`)
      .set('Cookie', customer1Cookie)
      .send({ date, slotId, lines: [{ productId: rohlikId, quantity }] })
      .expect(201);
    return response.body.id;
  }

  beforeAll(async () => {
    app = await createTestApp();
    clock = app.get(ClockService);
    cycles = app.get(CyclesService);
    service = app.get(ReservationsService);
    clock.setOverride(at0930);
    const seeded = await createSeededTenant(db);
    slug = seeded.slug;
    tenantId = seeded.tenantId;
    ownerCookie = await login(app, slug, 'majitel@kosile.example', password);
    customer1Cookie = await login(app, slug, 'zakaznik@kosile.example', password);
    customer2Cookie = await login(app, slug, 'zakaznik2@kosile.example', password);

    const customerRows = await db
      .select()
      .from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.name, 'Eva Svobodová')));
    customer1Id = customerRows[0].id;

    const productRows = await db.select().from(products).where(eq(products.tenantId, tenantId));
    rohlikId = productRows.find((row) => row.code === 'ROHLIK')!.id;

    const meta = await request(app.getHttpServer()).get(`/api/t/${slug}/meta`).expect(200);
    slot7 = meta.body.slots[0].id;
    slot9 = meta.body.slots[1].id;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('walks CONFIRMED to READY to PICKED_UP with events and rejects a later cancellation', async () => {
    clock.setOverride(at0930);
    const id = await createPhone('2026-12-02', slot7, 1);

    const ready = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations/${id}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'READY' })
      .expect(201);
    expect(ready.body.status).toBe('READY');

    const picked = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations/${id}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'PICKED_UP' })
      .expect(201);
    expect(picked.body.status).toBe('PICKED_UP');

    const rows = await db.select().from(reservations).where(eq(reservations.id, id));
    expect(rows[0].pickedUpAt).not.toBeNull();

    const detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/reservations/${id}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.events.map((event: { type: string }) => event.type)).toEqual([
      'CREATED',
      'READY',
      'PICKED_UP',
    ]);

    const cancelled = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations/${id}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'CANCELLED' })
      .expect(409);
    expect(cancelled.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('lets a customer cancel their own open-day reservation and reports canCancel', async () => {
    clock.setOverride(at0930);
    const id = await createOnline('2026-12-03', slot9, 1);

    const list = await request(app.getHttpServer())
      .get(`/api/t/${slug}/my/reservations`)
      .set('Cookie', customer1Cookie)
      .expect(200);
    const before = list.body.find((item: { id: string }) => item.id === id);
    expect(before.canCancel).toBe(true);

    const cancelled = await request(app.getHttpServer())
      .post(`/api/t/${slug}/my/reservations/${id}/cancel`)
      .set('Cookie', customer1Cookie)
      .send({})
      .expect(201);
    expect(cancelled.body.status).toBe('CANCELLED');
    expect(cancelled.body.canCancel).toBe(false);

    const events = await db
      .select()
      .from(reservationEvents)
      .where(and(eq(reservationEvents.tenantId, tenantId), eq(reservationEvents.reservationId, id)));
    expect(events.some((event) => event.type === 'CANCELLED')).toBe(true);
  });

  it('closes newly due cycles before a customer cancellation', async () => {
    clock.setOverride(at0930);
    const id = await createOnline('2026-12-04', slot9, 1);

    clock.setOverride(new Date('2026-12-03T16:30:00+01:00'));
    const denied = await request(app.getHttpServer())
      .post(`/api/t/${slug}/my/reservations/${id}/cancel`)
      .set('Cookie', customer1Cookie)
      .send({})
      .expect(422);
    expect(
      denied.body.error.details.some((violation: { code: string }) => violation.code === 'CANCEL_TOO_LATE'),
    ).toBe(true);
  });

  it('hides another customer reservation behind 404', async () => {
    clock.setOverride(at0930);
    const id = await createOnline('2026-12-04', slot9, 1);
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/my/reservations/${id}/cancel`)
      .set('Cookie', customer2Cookie)
      .send({})
      .expect(404);
  });

  it('rejects a customer cancellation after the cycle closed while staff can still cancel', async () => {
    clock.setOverride(at0930);
    const id = await createOnline('2026-12-05', slot9, 1);
    await cycles.closeCycle(tenantId, '2026-12-05', null);

    const denied = await request(app.getHttpServer())
      .post(`/api/t/${slug}/my/reservations/${id}/cancel`)
      .set('Cookie', customer1Cookie)
      .send({})
      .expect(422);
    expect(denied.body.error.code).toBe('RULE_VIOLATION');
    expect(
      denied.body.error.details.some((violation: { code: string }) => violation.code === 'CANCEL_TOO_LATE'),
    ).toBe(true);

    const staffCancel = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations/${id}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'CANCELLED' })
      .expect(201);
    expect(staffCancel.body.status).toBe('CANCELLED');
  });

  it('edits reservation lines within availability and records an UPDATED event', async () => {
    clock.setOverride(at0930);
    const id = await createPhone('2026-12-03', slot9, 1);

    const updated = await request(app.getHttpServer())
      .put(`/api/t/${slug}/reservations/${id}/lines`)
      .set('Cookie', ownerCookie)
      .send({ lines: [{ productId: rohlikId, quantity: 2 }], note: 'Změna' })
      .expect(200);
    expect(updated.body.lines[0].quantity).toBe(2);
    expect(updated.body.note).toBe('Změna');

    const detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/reservations/${id}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.events.map((event: { type: string }) => event.type)).toContain('UPDATED');

    const tooMany = await request(app.getHttpServer())
      .put(`/api/t/${slug}/reservations/${id}/lines`)
      .set('Cookie', ownerCookie)
      .send({ lines: [{ productId: rohlikId, quantity: 2000 }] })
      .expect(409);
    expect(tooMany.body.error.code).toBe('NOT_AVAILABLE');
  });

  it('marks due reservations as no-shows and enforces the same-day pickup rule', async () => {
    clock.setOverride(at0930);
    const first = await createPhone('2026-12-02', slot7, 1);
    const second = await createPhone('2026-12-02', slot7, 1);

    clock.setOverride(new Date('2026-12-02T09:29:00+01:00'));
    const early = await request(app.getHttpServer())
      .get(`/api/t/${slug}/reservations/${first}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(early.body.status).toBe('CONFIRMED');
    const earlyCount = await cyclesDueNoShows();
    expect(earlyCount).toBe(0);

    clock.setOverride(new Date('2026-12-02T09:31:00+01:00'));
    const lateCount = await cyclesDueNoShows();
    expect(lateCount).toBe(2);
    const marked = await db.select().from(reservations).where(eq(reservations.id, first));
    expect(marked[0].status).toBe('NO_SHOW');
    const events = await db
      .select()
      .from(reservationEvents)
      .where(and(eq(reservationEvents.tenantId, tenantId), eq(reservationEvents.reservationId, first)));
    expect(events.some((event) => event.type === 'NO_SHOW')).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations/${first}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'PICKED_UP' })
      .expect(201);

    clock.setOverride(new Date('2026-12-03T09:31:00+01:00'));
    const nextDay = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations/${second}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'PICKED_UP' })
      .expect(409);
    expect(nextDay.body.error.code).toBe('INVALID_TRANSITION');
  });

  async function cyclesDueNoShows(): Promise<number> {
    return service.markNoShows(tenantId);
  }
});
