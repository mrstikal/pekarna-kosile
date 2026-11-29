import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { and, eq } from 'drizzle-orm';
import {
  customers,
  products,
  reservationLines,
  reservations,
  standingOrderConflicts,
  standingOrders,
} from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { MaterializerService } from '../src/standing-orders/materializer.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';

describe('standing orders', () => {
  const db = getTestDb();
  let app: INestApplication;
  let clock: ClockService;
  let materializer: MaterializerService;
  let slug: string;
  let tenantId: string;
  let ownerCookie: string;
  let bakerCookie: string;
  let penzionOrderId: string;
  let penzionCustomerId: string;
  let rohlikId: string;
  let croissantId: string;
  let slot7: string;

  const at0930 = new Date('2026-12-01T09:30:00+01:00');
  const password = 'Kosile2026!';

  beforeAll(async () => {
    app = await createTestApp();
    clock = app.get(ClockService);
    materializer = app.get(MaterializerService);
    clock.setOverride(at0930);
    const seeded = await createSeededTenant(db);
    slug = seeded.slug;
    tenantId = seeded.tenantId;
    ownerCookie = await login(app, slug, 'majitel@kosile.example', password);
    bakerCookie = await login(app, slug, 'pekar@kosile.example', password);

    const productRows = await db.select().from(products).where(eq(products.tenantId, tenantId));
    rohlikId = productRows.find((row) => row.code === 'ROHLIK')!.id;
    croissantId = productRows.find((row) => row.code === 'CROISSANT')!.id;

    const customerRows = await db
      .select()
      .from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.name, 'Penzion Lípa')));
    penzionCustomerId = customerRows[0].id;
    const orderRows = await db
      .select()
      .from(standingOrders)
      .where(
        and(eq(standingOrders.tenantId, tenantId), eq(standingOrders.customerId, penzionCustomerId)),
      );
    penzionOrderId = orderRows[0].id;

    const meta = await request(app.getHttpServer()).get(`/api/t/${slug}/meta`).expect(200);
    slot7 = meta.body.slots[0].id;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('rejects a duplicate product inside the lines', async () => {
    clock.setOverride(at0930);
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/standing-orders`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: penzionCustomerId,
        slotId: slot7,
        weekdays: [1],
        validFrom: '2026-12-01',
        validTo: null,
        lines: [
          { productId: rohlikId, quantity: 5 },
          { productId: rohlikId, quantity: 3 },
        ],
      })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('materializes every open weekday for the seeded Penzion Lípa order', async () => {
    clock.setOverride(at0930);
    const created = await materializer.materializeAll(tenantId);
    expect(created).toBeGreaterThan(0);

    const rows = await db
      .select()
      .from(reservations)
      .where(
        and(eq(reservations.tenantId, tenantId), eq(reservations.standingOrderId, penzionOrderId)),
      );
    const dates = rows.map((row) => row.date).sort();
    expect(dates).toEqual([
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-14',
      '2026-12-15',
    ]);

    const monday = rows.find((row) => row.date === '2026-12-07');
    expect(monday).toBeDefined();
    const mondayLines = await db
      .select({ productId: reservationLines.productId })
      .from(reservationLines)
      .where(eq(reservationLines.reservationId, monday!.id));
    expect(mondayLines.map((line) => line.productId)).not.toContain(croissantId);

    const conflicts = await db
      .select()
      .from(standingOrderConflicts)
      .where(
        and(
          eq(standingOrderConflicts.tenantId, tenantId),
          eq(standingOrderConflicts.standingOrderId, penzionOrderId),
          eq(standingOrderConflicts.date, '2026-12-07'),
        ),
      );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].reason).toBe('PARTIAL');
    expect(conflicts[0].message).toContain('Croissant');
  });

  it('is idempotent when run again', async () => {
    clock.setOverride(at0930);
    const before = await db.select().from(reservations).where(eq(reservations.tenantId, tenantId));
    const conflictsBefore = await db
      .select()
      .from(standingOrderConflicts)
      .where(eq(standingOrderConflicts.tenantId, tenantId));
    await materializer.materializeAll(tenantId);
    const after = await db.select().from(reservations).where(eq(reservations.tenantId, tenantId));
    const conflictsAfter = await db
      .select()
      .from(standingOrderConflicts)
      .where(eq(standingOrderConflicts.tenantId, tenantId));
    expect(after).toHaveLength(before.length);
    expect(conflictsAfter).toHaveLength(conflictsBefore.length);
  });

  it('creates and materializes a new Saturday standing order', async () => {
    clock.setOverride(at0930);
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/standing-orders`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: penzionCustomerId,
        slotId: slot7,
        weekdays: [6],
        validFrom: '2026-12-01',
        validTo: null,
        note: 'Soboty',
        lines: [{ productId: rohlikId, quantity: 5 }],
      })
      .expect(201);
    expect(response.body.isActive).toBe(true);
    expect(response.body.customer.name).toBe('Penzion Lípa');
    expect(response.body.lines[0].productName).toBe('Rohlík tukový');
    const orderId = response.body.id;

    const rows = await db
      .select()
      .from(reservations)
      .where(and(eq(reservations.tenantId, tenantId), eq(reservations.standingOrderId, orderId)));
    const dates = rows.map((row) => row.date).sort();
    expect(dates).toEqual(['2026-12-05', '2026-12-12']);
  });

  it('stops future materialization after deactivation', async () => {
    clock.setOverride(at0930);
    const created = await request(app.getHttpServer())
      .post(`/api/t/${slug}/standing-orders`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: penzionCustomerId,
        slotId: slot7,
        weekdays: [6],
        validFrom: '2026-12-01',
        validTo: null,
        lines: [{ productId: rohlikId, quantity: 5 }],
      })
      .expect(201);
    const orderId = created.body.id;

    const list = await request(app.getHttpServer())
      .get(`/api/t/${slug}/standing-orders`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const listed = list.body.find((item: { id: string }) => item.id === orderId);
    expect(listed).toBeDefined();
    expect(listed.customer.name).toBe('Penzion Lípa');
    expect(listed.lines[0].productName).toBe('Rohlík tukový');

    clock.setOverride(new Date('2026-12-05T09:30:00+01:00'));
    await request(app.getHttpServer())
      .put(`/api/t/${slug}/standing-orders/${orderId}`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: penzionCustomerId,
        slotId: slot7,
        weekdays: [6],
        validFrom: '2026-12-01',
        validTo: null,
        isActive: false,
        lines: [{ productId: rohlikId, quantity: 5 }],
      })
      .expect(200);

    const before = await db
      .select()
      .from(reservations)
      .where(and(eq(reservations.tenantId, tenantId), eq(reservations.standingOrderId, orderId)));
    expect(before).toHaveLength(2);

    const keptInactive = await request(app.getHttpServer())
      .put(`/api/t/${slug}/standing-orders/${orderId}`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: penzionCustomerId,
        slotId: slot7,
        weekdays: [6],
        validFrom: '2026-12-01',
        validTo: null,
        lines: [{ productId: rohlikId, quantity: 5 }],
      })
      .expect(200);
    expect(keptInactive.body.isActive).toBe(false);

    const newOnes = await materializer.materializeOne(tenantId, orderId);
    expect(newOnes).toBe(0);
    const rows = await db
      .select()
      .from(reservations)
      .where(and(eq(reservations.tenantId, tenantId), eq(reservations.standingOrderId, orderId)));
    expect(rows.map((row) => row.id).sort()).toEqual(before.map((row) => row.id).sort());
    expect(rows.map((row) => row.date)).not.toContain('2026-12-19');
  });

  it('resolves a conflict', async () => {
    clock.setOverride(at0930);
    const list = await request(app.getHttpServer())
      .get(`/api/t/${slug}/standing-order-conflicts?resolved=false`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(list.body.length).toBeGreaterThan(0);
    const conflict = list.body[0];
    expect(conflict.customerName).toBeTruthy();

    const resolved = await request(app.getHttpServer())
      .post(`/api/t/${slug}/standing-order-conflicts/${conflict.id}/resolve`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(201);
    expect(resolved.body.resolved).toBe(true);

    const again = await request(app.getHttpServer())
      .get(`/api/t/${slug}/standing-order-conflicts?resolved=false`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(again.body.some((item: { id: string }) => item.id === conflict.id)).toBe(false);
  });

  it('forbids the BAKER role', async () => {
    clock.setOverride(at0930);
    await request(app.getHttpServer())
      .get(`/api/t/${slug}/standing-orders`)
      .set('Cookie', bakerCookie)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/t/${slug}/standing-order-conflicts`)
      .set('Cookie', bakerCookie)
      .expect(403);
  });
});
