import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import request from 'supertest';
import { customers, customerLinkRequests, sessions, tenants } from '@bakery/db';
import { eq } from 'drizzle-orm';
import { AuthGuard } from '../src/auth/auth.guard';
import { hashToken } from '../src/auth/password';
import { Roles } from '../src/auth/roles.decorator';
import { RolesGuard } from '../src/auth/roles.guard';
import { TenantGuard } from '../src/tenancy/tenant.guard';
import { login } from './helpers/auth';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant } from './helpers/fixtures';
import { createTestApp } from './helpers/app';

@Controller('t/:slug/roles-test')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
class RolesTestController {
  @Get()
  @Roles('OWNER')
  get(): { ok: boolean } {
    return { ok: true };
  }
}

describe('auth', () => {
  const db = getTestDb();
  let app: INestApplication;
  let slug: string;
  let otherSlug: string;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [RolesTestController] });
    const tenant = await createBareTenant(db, {
      users: [
        { email: 'owner@test.example', role: 'OWNER', displayName: 'Majitel' },
        { email: 'staff@test.example', role: 'STAFF', displayName: 'Prodavačka', linkCustomer: true },
        { email: 'inactive@test.example', role: 'STAFF', displayName: 'Neaktivní', isActive: false },
      ],
    });
    slug = tenant.slug;
    const other = await createBareTenant(db);
    otherSlug = other.slug;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('logs in and sets an HttpOnly SameSite=Lax cookie', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'owner@test.example', password: 'Test1234!' })
      .expect(200);
    const header = response.headers['set-cookie'] as unknown as string[];
    const cookie = header.join(';');
    expect(cookie).toContain('bakery_sid=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(response.body.email).toBe('owner@test.example');
    expect(response.body.role).toBe('OWNER');
  });

  it('renews the browser cookie when sliding expiry extends the session', async () => {
    const loginResponse = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'owner@test.example', password: 'Test1234!' })
      .expect(200);
    const cookie = (loginResponse.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const token = cookie.slice('bakery_sid='.length);
    const [session] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, hashToken(token)))
      .limit(1);
    await db
      .update(sessions)
      .set({ lastSeenAt: new Date(Date.now() - 2 * 60 * 60 * 1000) })
      .where(eq(sessions.id, session.id));

    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/auth/me`)
      .set('Cookie', cookie)
      .expect(200);
    const refreshed = (response.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
    expect(refreshed.join(';')).toContain('Max-Age=2592000');

    const [after] = await db.select().from(sessions).where(eq(sessions.id, session.id));
    expect(after.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000);
  });

  it('rejects a wrong password', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'owner@test.example', password: 'wrong-password' })
      .expect(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects an inactive user', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'inactive@test.example', password: 'Test1234!' })
      .expect(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns 401 without a cookie and 200 with a cookie', async () => {
    await request(app.getHttpServer()).get(`/api/t/${slug}/auth/me`).expect(401);
    const cookie = await login(app, slug, 'owner@test.example', 'Test1234!');
    const response = await request(app.getHttpServer())
      .get(`/api/t/${slug}/auth/me`)
      .set('Cookie', cookie)
      .expect(200);
    expect(response.body.email).toBe('owner@test.example');
  });

  it('revokes the session on logout', async () => {
    const cookie = await login(app, slug, 'owner@test.example', 'Test1234!');
    await request(app.getHttpServer()).post(`/api/t/${slug}/auth/logout`).set('Cookie', cookie).send({}).expect(204);
    await request(app.getHttpServer()).get(`/api/t/${slug}/auth/me`).set('Cookie', cookie).expect(401);
  });

  it('rejects a cookie from another tenant', async () => {
    const cookie = await login(app, slug, 'owner@test.example', 'Test1234!');
    await request(app.getHttpServer()).get(`/api/t/${otherSlug}/auth/me`).set('Cookie', cookie).expect(401);
  });

  it('enforces roles', async () => {
    const staffCookie = await login(app, slug, 'staff@test.example', 'Test1234!');
    const ownerCookie = await login(app, slug, 'owner@test.example', 'Test1234!');
    const forbidden = await request(app.getHttpServer())
      .get(`/api/t/${slug}/roles-test`)
      .set('Cookie', staffCookie)
      .expect(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
    await request(app.getHttpServer()).get(`/api/t/${slug}/roles-test`).set('Cookie', ownerCookie).expect(200);
  });

  it('registers a new customer and links it', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/register`)
      .send({ name: 'Nová Zákaznice', email: 'nova@test.example', phone: '777 111 222', password: 'Test1234!', consent: true })
      .expect(201);
    expect(response.body.pendingLink).toBe(false);
    expect(response.body.customer.phone).toBe('+420777111222');
    expect(response.body.customer).not.toBeNull();
  });

  it('creates a pending link request for an existing phone', async () => {
    const [tenantRow] = await db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
    const [customer] = await db
      .insert(customers)
      .values({
        tenantId: tenantRow.id,
        name: 'Existující Zákazník',
        phone: '+420777333444',
        kind: 'PERSON',
        note: '',
        searchText: 'existujici zakaznik',
      })
      .returning();

    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/register`)
      .send({ name: 'Propojení', email: 'propojeni@test.example', phone: '777 333 444', password: 'Test1234!', consent: true })
      .expect(201);
    expect(response.body.pendingLink).toBe(true);

    const rows = await db
      .select()
      .from(customerLinkRequests)
      .where(eq(customerLinkRequests.customerId, customer.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('PENDING');
  });

  it('rejects a duplicate e-mail', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/register`)
      .send({ name: 'Duplikát', email: 'owner@test.example', phone: '777 999 888', password: 'Test1234!', consent: true })
      .expect(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('rejects an invalid phone', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/register`)
      .send({ name: 'Špatný Telefon', email: 'telefon@test.example', phone: '123', password: 'Test1234!', consent: true })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].path).toBe('phone');
  });
});
