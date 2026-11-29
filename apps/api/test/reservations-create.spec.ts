import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { and, eq } from 'drizzle-orm';
import { customers, emailOutbox, products } from '@bakery/db';
import { ClockService } from '../src/common/clock.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createSeededTenant } from './helpers/fixtures';

describe('reservation creation and availability', () => {
  const db = getTestDb();
  let app: INestApplication;
  let clock: ClockService;
  let slug: string;
  let tenantId: string;
  let ownerCookie: string;
  let customerCookie: string;
  let evaId: string;
  let rohlikId: string;
  let chlebId: string;
  let slot7: string;
  let slot9: string;
  let slot11: string;
  const slotStarts = new Map<string, number>();

  const at0930 = new Date('2026-12-01T09:30:00+01:00');
  const password = 'Kosile2026!';

  beforeAll(async () => {
    app = await createTestApp();
    clock = app.get(ClockService);
    clock.setOverride(at0930);
    const seeded = await createSeededTenant(db);
    slug = seeded.slug;
    tenantId = seeded.tenantId;
    ownerCookie = await login(app, slug, 'majitel@kosile.example', password);
    customerCookie = await login(app, slug, 'zakaznik@kosile.example', password);

    const customerRows = await db
      .select()
      .from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.name, 'Eva Svobodová')));
    evaId = customerRows[0].id;

    const productRows = await db.select().from(products).where(eq(products.tenantId, tenantId));
    rohlikId = productRows.find((row) => row.code === 'ROHLIK')!.id;
    chlebId = productRows.find((row) => row.code === 'CHLEB_KONZUMNI')!.id;

    const meta = await request(app.getHttpServer()).get(`/api/t/${slug}/meta`).expect(200);
    slot7 = meta.body.slots[0].id;
    slot9 = meta.body.slots[1].id;
    slot11 = meta.body.slots[2].id;
    for (const slot of meta.body.slots as { id: string; startMinute: number }[]) {
      slotStarts.set(slot.id, slot.startMinute);
    }
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('lets staff create a phone reservation with waves, total, event and e-mail', async () => {
    clock.setOverride(at0930);
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: evaId,
        date: '2026-12-02',
        slotId: slot7,
        lines: [
          { productId: rohlikId, quantity: 10 },
          { productId: chlebId, quantity: 1 },
        ],
      })
      .expect(201);
    expect(response.body.channel).toBe('PHONE');
    expect(response.body.status).toBe('CONFIRMED');
    expect(response.body.totalHalers).toBe(10 * 590 + 6200);
    expect(response.body.lines).toHaveLength(2);
    for (const line of response.body.lines) {
      expect(line.waveId).toBeTruthy();
      expect(line.lineTotalHalers).toBe(line.quantity * line.unitPriceHalers);
    }

    const detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/reservations/${response.body.id}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.events).toHaveLength(1);
    expect(detail.body.events[0].type).toBe('CREATED');

    const outbox = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.tenantId, tenantId), eq(emailOutbox.kind, 'reservationConfirmed')));
    expect(outbox.length).toBeGreaterThan(0);
    expect(outbox.some((row) => row.relatedId === response.body.id)).toBe(true);
  });

  it('lets a customer create an online reservation', async () => {
    clock.setOverride(at0930);
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/my/reservations`)
      .set('Cookie', customerCookie)
      .send({ date: '2026-12-02', slotId: slot9, lines: [{ productId: rohlikId, quantity: 2 }] })
      .expect(201);
    expect(response.body.channel).toBe('ONLINE');
    expect(response.body.customer.id).toBe(evaId);

    const list = await request(app.getHttpServer())
      .get(`/api/t/${slug}/my/reservations`)
      .set('Cookie', customerCookie)
      .expect(200);
    expect(list.body.map((item: { id: string }) => item.id)).toContain(response.body.id);
  });

  it('rejects an online line above the online limit', async () => {
    clock.setOverride(at0930);
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/my/reservations`)
      .set('Cookie', customerCookie)
      .send({ date: '2026-12-02', slotId: slot9, lines: [{ productId: rohlikId, quantity: 31 }] })
      .expect(422);
    expect(response.body.error.code).toBe('RULE_VIOLATION');
    expect(
      response.body.error.details.some((violation: { code: string }) => violation.code === 'LINE_LIMIT'),
    ).toBe(true);
  });

  it('rejects an online same-day slot that is too soon while phone still accepts it', async () => {
    clock.setOverride(new Date('2026-12-01T10:30:00+01:00'));
    const online = await request(app.getHttpServer())
      .post(`/api/t/${slug}/my/reservations`)
      .set('Cookie', customerCookie)
      .send({ date: '2026-12-01', slotId: slot11, lines: [{ productId: rohlikId, quantity: 1 }] })
      .expect(422);
    expect(
      online.body.error.details.some((violation: { code: string }) => violation.code === 'SLOT_TOO_SOON'),
    ).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: evaId,
        date: '2026-12-01',
        slotId: slot11,
        lines: [{ productId: rohlikId, quantity: 1 }],
      })
      .expect(201);
  });

  it('rejects a closed day', async () => {
    clock.setOverride(at0930);
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: evaId,
        date: '2026-12-06',
        slotId: slot9,
        lines: [{ productId: rohlikId, quantity: 1 }],
      })
      .expect(422);
    expect(
      response.body.error.details.some((violation: { code: string }) => violation.code === 'DAY_CLOSED'),
    ).toBe(true);
  });

  it('rejects a quantity above availability with NOT_AVAILABLE', async () => {
    clock.setOverride(at0930);
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/reservations`)
      .set('Cookie', ownerCookie)
      .send({
        customerId: evaId,
        date: '2026-12-02',
        slotId: slot7,
        lines: [{ productId: rohlikId, quantity: 2000 }],
      })
      .expect(409);
    expect(response.body.error.code).toBe('NOT_AVAILABLE');
    expect(response.body.error.details.items[0].maxAvailable).toBeLessThan(2000);
  });

  it('allows exactly one of two competing reservations', async () => {
    clock.setOverride(at0930);
    const availability = await request(app.getHttpServer())
      .get(`/api/t/${slug}/availability?date=2026-12-03`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const product = availability.body.products.find((item: { productId: string }) => item.productId === rohlikId);
    const slot = product.slots.find((item: { slotId: string }) => item.slotId === slot7);
    const available = slot.available;
    expect(available).toBeGreaterThan(1);
    const quantity = Math.ceil(available * 0.6);

    const body = {
      customerId: evaId,
      date: '2026-12-03',
      slotId: slot7,
      lines: [{ productId: rohlikId, quantity }],
    };
    const [first, second] = await Promise.all([
      request(app.getHttpServer()).post(`/api/t/${slug}/reservations`).set('Cookie', ownerCookie).send(body),
      request(app.getHttpServer()).post(`/api/t/${slug}/reservations`).set('Cookie', ownerCookie).send(body),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('rejects an online reservation from a user waiting for a link', async () => {
    clock.setOverride(at0930);
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/register`)
      .send({
        name: 'Čekající Zákaznice',
        email: 'cekajici@kosile.example',
        phone: '602 200 201',
        password: 'Test1234!',
        consent: true,
      })
      .expect(201);
    const cookie = await login(app, slug, 'cekajici@kosile.example', 'Test1234!');
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/my/reservations`)
      .set('Cookie', cookie)
      .send({ date: '2026-12-02', slotId: slot9, lines: [{ productId: rohlikId, quantity: 1 }] })
      .expect(422);
    expect(
      response.body.error.details.some((violation: { code: string }) => violation.code === 'NOT_LINKED'),
    ).toBe(true);
  });

  it('does not expose reservations of another tenant', async () => {
    clock.setOverride(at0930);
    const other = await createSeededTenant(db);
    const otherOwner = await login(app, other.slug, 'majitel@kosile.example', password);
    const otherProducts = await db.select().from(products).where(eq(products.tenantId, other.tenantId));
    const otherRohlik = otherProducts.find((row) => row.code === 'ROHLIK')!.id;
    const otherCustomers = await db.select().from(customers).where(eq(customers.tenantId, other.tenantId));
    const otherMeta = await request(app.getHttpServer()).get(`/api/t/${other.slug}/meta`).expect(200);
    const created = await request(app.getHttpServer())
      .post(`/api/t/${other.slug}/reservations`)
      .set('Cookie', otherOwner)
      .send({
        customerId: otherCustomers[0].id,
        date: '2026-12-02',
        slotId: otherMeta.body.slots[0].id,
        lines: [{ productId: otherRohlik, quantity: 1 }],
      })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/api/t/${slug}/reservations/${created.body.id}`)
      .set('Cookie', ownerCookie)
      .expect(404);
  });

  it('serves public availability with online rules only', async () => {
    clock.setOverride(at0930);
    const catalog = await request(app.getHttpServer()).get(`/api/t/${slug}/public/catalog`).expect(200);
    const publicAvailability = await request(app.getHttpServer())
      .get(`/api/t/${slug}/public/availability?date=2026-12-01`)
      .expect(200);
    const catalogIds = catalog.body.map((item: { id: string }) => item.id).sort();
    const availabilityIds = publicAvailability.body.products
      .map((item: { productId: string }) => item.productId)
      .sort();
    expect(availabilityIds).toEqual(catalogIds);

    for (const product of publicAvailability.body.products) {
      expect(product.state).toBe(product.unavailableReason === null ? 'OPEN' : 'CLOSED');
      for (const slot of product.slots) {
        if ((slotStarts.get(slot.slotId) ?? 0) < 570 + 60) {
          expect(slot.available).toBe(0);
        }
      }
    }

    const closedDay = await request(app.getHttpServer())
      .get(`/api/t/${slug}/availability?date=2026-12-06`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const closedProducts = closedDay.body.products.filter(
      (item: { unavailableReason: string | null }) => item.unavailableReason !== null,
    );
    expect(closedProducts.length).toBeGreaterThan(0);
    for (const product of closedProducts) {
      expect(product.state).toBe('CLOSED');
    }
  });
});
