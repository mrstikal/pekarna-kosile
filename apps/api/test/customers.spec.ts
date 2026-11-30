import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { customerLinkRequests, emailOutbox, reservations, users } from '@bakery/db';
import { and, eq } from 'drizzle-orm';
import { ClockService } from '../src/common/clock.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant } from './helpers/fixtures';

describe('customers', () => {
  const db = getTestDb();
  let app: INestApplication;
  let slug: string;
  let tenantId: string;
  let slotId: string;
  let ownerCookie: string;
  let staffCookie: string;
  let bakerCookie: string;
  let customerId: string;
  let linkRequestId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const tenant = await createBareTenant(db, {
      users: [
        { email: 'owner@customers.example', role: 'OWNER', displayName: 'Majitel' },
        { email: 'staff@customers.example', role: 'STAFF', displayName: 'Prodavačka' },
        { email: 'baker@customers.example', role: 'BAKER', displayName: 'Pekař' },
      ],
    });
    slug = tenant.slug;
    tenantId = tenant.tenant.id;
    slotId = tenant.slots[0].id;
    app.get(ClockService).setOverride(new Date('2026-12-01T09:30:00+01:00'));
    ownerCookie = await login(app, slug, 'owner@customers.example', 'Test1234!');
    staffCookie = await login(app, slug, 'staff@customers.example', 'Test1234!');
    bakerCookie = await login(app, slug, 'baker@customers.example', 'Test1234!');
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('creates a customer with a normalized phone', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/customers`)
      .set('Cookie', ownerCookie)
      .send({ name: 'Kučerová', phone: '731 123 456', kind: 'PERSON' })
      .expect(201);
    expect(response.body.name).toBe('Kučerová');
    expect(response.body.phone).toBe('+420731123456');
    expect(response.body.kind).toBe('PERSON');
    expect(response.body.email).toBeNull();
    expect(response.body.isLinked).toBe(false);
    expect(response.body.noShowCount).toBe(0);
    expect(response.body.blockedOnline).toBe(false);
    customerId = response.body.id;
  });

  it('rejects an invalid phone', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/customers`)
      .set('Cookie', ownerCookie)
      .send({ name: 'Špatný Telefon', phone: '123', kind: 'PERSON' })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].path).toBe('phone');
    expect(response.body.error.details[0].message).toBe('Zadejte platné české telefonní číslo.');
  });

  it('searches by name without diacritics', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/customers?q=kucerova`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.body.map((customer: { name: string }) => customer.name)).toContain('Kučerová');
  });

  it('searches by a part of the phone', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/customers?q=731 1`)
      .set('Cookie', staffCookie)
      .expect(200);
    expect(response.body.map((customer: { id: string }) => customer.id)).toContain(customerId);
  });

  it('rejects a duplicate phone', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/customers`)
      .set('Cookie', ownerCookie)
      .send({ name: 'Jiná Kučerová', phone: '+420731123456', kind: 'PERSON' })
      .expect(409);
    expect(response.body.error.code).toBe('PHONE_TAKEN');
    expect(response.body.error.message).toBe('Zákazník s tímto telefonem už existuje.');
  });

  it('returns the customer detail with recent reservations', async () => {
    await db.insert(reservations).values({
      tenantId,
      customerId,
      date: '2026-12-02',
      slotId,
      channel: 'PHONE',
      status: 'CONFIRMED',
      totalHalers: 11800,
    });
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/customers/${customerId}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(response.body.id).toBe(customerId);
    expect(response.body.recentReservations).toHaveLength(1);
    expect(response.body.recentReservations[0].date).toBe('2026-12-02');
    expect(response.body.recentReservations[0].totalHalers).toBe(11800);
  });

  it('updates a customer and keeps it findable by the new name', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/api/t/${slug}/customers/${customerId}`)
      .set('Cookie', ownerCookie)
      .send({ name: 'Kučerová Nová', email: 'kucerova@example.com', note: 'Poznámka' })
      .expect(200);
    expect(response.body.name).toBe('Kučerová Nová');
    expect(response.body.email).toBe('kucerova@example.com');
    expect(response.body.note).toBe('Poznámka');

    const search = await request(app.getHttpServer())
      .get(`/api/t/${slug}/customers?q=kucerova`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(search.body.map((customer: { id: string }) => customer.id)).toContain(customerId);
  });

  it('creates a pending link request when registering with an existing phone', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/register`)
      .send({
        name: 'Nová Kučerová',
        email: 'nova.kucerova@example.com',
        phone: '731 123 456',
        password: 'Test1234!',
        consent: true,
      })
      .expect(201);
    expect(response.body.pendingLink).toBe(true);
    expect(response.body.customer).toBeNull();

    const list = await request(app.getHttpServer())
      .get(`/api/t/${slug}/customer-link-requests?status=PENDING`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const requestForCustomer = list.body.find(
      (item: { customer: { id: string } }) => item.customer.id === customerId,
    );
    expect(requestForCustomer).toBeDefined();
    expect(requestForCustomer.status).toBe('PENDING');
    expect(requestForCustomer.user.email).toBe('nova.kucerova@example.com');
    expect(requestForCustomer.customer.phone).toBe('+420731123456');
    linkRequestId = requestForCustomer.id;
  });

  it('approves the link request and links the user to the customer', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/customer-link-requests/${linkRequestId}/approve`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(201);
    expect(response.body.status).toBe('APPROVED');

    const customerCookie = await login(app, slug, 'nova.kucerova@example.com', 'Test1234!');
    const me = await request(app.getHttpServer())
      .get(`/api/t/${slug}/auth/me`)
      .set('Cookie', customerCookie)
      .expect(200);
    expect(me.body.pendingLink).toBe(false);
    expect(me.body.customer.id).toBe(customerId);

    const outbox = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.tenantId, tenantId), eq(emailOutbox.kind, 'linkApproved')));
    expect(outbox).toHaveLength(1);
    expect(outbox[0].toAddress).toBe('nova.kucerova@example.com');

    const detail = await request(app.getHttpServer())
      .get(`/api/t/${slug}/customers/${customerId}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(detail.body.isLinked).toBe(true);
  });

  it('rejects approving the same link request twice', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/customer-link-requests/${linkRequestId}/approve`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(409);
    expect(response.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('commits the approval together with its queued notification', async () => {
    const customer = await request(app.getHttpServer())
      .post(`/api/t/${slug}/customers`)
      .set('Cookie', ownerCookie)
      .send({ name: 'Fronta e-mailů', phone: '731 555 333', kind: 'PERSON' })
      .expect(201);
    const email = 'queued.link@example.com';
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/register`)
      .send({ name: 'Fronta', email, phone: '731 555 333', password: 'Test1234!', consent: true })
      .expect(201);
    const list = await request(app.getHttpServer())
      .get(`/api/t/${slug}/customer-link-requests?status=PENDING`)
      .set('Cookie', ownerCookie)
      .expect(200);
    const pending = list.body.find(
      (item: { customer: { id: string } }) => item.customer.id === customer.body.id,
    );
    await request(app.getHttpServer())
      .post(`/api/t/${slug}/customer-link-requests/${pending.id}/approve`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(201);

    const requestRows = await db
      .select()
      .from(customerLinkRequests)
      .where(eq(customerLinkRequests.id, pending.id));
    expect(requestRows[0].status).toBe('APPROVED');
    const userRows = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.email, email)));
    expect(userRows[0].customerId).toBe(customer.body.id);
    const queuedRows = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.tenantId, tenantId), eq(emailOutbox.relatedId, pending.id)));
    expect(queuedRows).toHaveLength(1);
    expect(queuedRows[0].kind).toBe('linkApproved');
    expect(queuedRows[0].deliveredAt).toBeNull();
  });

  it('forbids the BAKER role', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/customers`)
      .set('Cookie', bakerCookie)
      .expect(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});
