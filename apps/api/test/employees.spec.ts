import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { users } from '@bakery/db';
import { eq } from 'drizzle-orm';
import { ClockService } from '../src/common/clock.service';
import { login } from './helpers/auth';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant } from './helpers/fixtures';

describe('employees', () => {
  const db = getTestDb();
  let app: INestApplication;
  let slug: string;
  let otherSlug: string;
  let otherEmployeeId: string;
  let ownerCookie: string;
  let staffCookie: string;

  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    app.get(ClockService).setOverride(new Date('2026-12-01T09:30:00+01:00'));
    const tenant = await createBareTenant(db, {
      users: [
        { email: 'owner@employees.example', role: 'OWNER', displayName: 'Majitel' },
        { email: 'staff@employees.example', role: 'STAFF', displayName: 'Jana Prodavačka' },
        { email: 'baker@employees.example', role: 'BAKER', displayName: 'Petr Pekař' },
        { email: 'customer@employees.example', role: 'CUSTOMER', displayName: 'Zákazník' },
      ],
    });
    slug = tenant.slug;
    const other = await createBareTenant(db, {
      users: [{ email: 'baker@other.example', role: 'BAKER', displayName: 'Cizí pekař' }],
    });
    otherSlug = other.slug;
    const otherRow = await db.select().from(users).where(eq(users.tenantId, other.tenant.id));
    otherEmployeeId = otherRow[0].id;
    ownerCookie = await login(app, slug, 'owner@employees.example', 'Test1234!');
    staffCookie = await login(app, slug, 'staff@employees.example', 'Test1234!');
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('lists only active employees (STAFF and BAKER) for the owner', async () => {
    const response = await api().get(`/api/t/${slug}/employees`).set('Cookie', ownerCookie).expect(200);
    expect(response.body.map((row: { email: string }) => row.email)).toEqual([
      'staff@employees.example',
      'baker@employees.example',
    ]);
    expect(response.body[0].role).toBe('STAFF');
  });

  it('forbids employee management to non-owners', async () => {
    await api().get(`/api/t/${slug}/employees`).set('Cookie', staffCookie).expect(403);
    await api().get(`/api/t/${slug}/employees`).expect(401);
  });

  it('creates an employee who can log in with the assigned role', async () => {
    const created = await api()
      .post(`/api/t/${slug}/employees`)
      .set('Cookie', ownerCookie)
      .send({ displayName: 'Lucie Nová', email: 'Lucie@Employees.example', role: 'BAKER', password: 'Heslo1234' })
      .expect(201);
    expect(created.body.email).toBe('lucie@employees.example');
    expect(created.body.role).toBe('BAKER');
    const login = await api()
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'lucie@employees.example', password: 'Heslo1234' })
      .expect(200);
    expect(login.body.role).toBe('BAKER');
  });

  it('rejects an e-mail used by another account', async () => {
    const duplicate = await api()
      .post(`/api/t/${slug}/employees`)
      .set('Cookie', ownerCookie)
      .send({ displayName: 'Kopie', email: 'customer@employees.example', role: 'STAFF', password: 'Heslo1234' })
      .expect(409);
    expect(duplicate.body.error.code).toBe('EMAIL_TAKEN');
    await api()
      .post(`/api/t/${slug}/employees`)
      .set('Cookie', ownerCookie)
      .send({ displayName: 'Kopie', email: 'owner@employees.example', role: 'STAFF', password: 'Heslo1234' })
      .expect(409);
  });

  it('validates the input', async () => {
    const response = await api()
      .post(`/api/t/${slug}/employees`)
      .set('Cookie', ownerCookie)
      .send({ displayName: 'X', email: 'neplatny', role: 'OWNER', password: 'kratke' })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('changes the role and ends the existing sessions of the employee', async () => {
    const list = await api().get(`/api/t/${slug}/employees`).set('Cookie', ownerCookie).expect(200);
    const baker = list.body.find((row: { email: string }) => row.email === 'baker@employees.example');
    const bakerCookie = await login(app, slug, 'baker@employees.example', 'Test1234!');
    await api().get(`/api/t/${slug}/auth/me`).set('Cookie', bakerCookie).expect(200);

    const updated = await api()
      .put(`/api/t/${slug}/employees/${baker.id}`)
      .set('Cookie', ownerCookie)
      .send({ displayName: 'Petr Prodavač', email: 'baker@employees.example', role: 'STAFF' })
      .expect(200);
    expect(updated.body.role).toBe('STAFF');
    expect(updated.body.displayName).toBe('Petr Prodavač');
    await api().get(`/api/t/${slug}/auth/me`).set('Cookie', bakerCookie).expect(401);
    const relogin = await api()
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'baker@employees.example', password: 'Test1234!' })
      .expect(200);
    expect(relogin.body.role).toBe('STAFF');
  });

  it('keeps the password when it is omitted and replaces it when given', async () => {
    const list = await api().get(`/api/t/${slug}/employees`).set('Cookie', ownerCookie).expect(200);
    const staff = list.body.find((row: { email: string }) => row.email === 'staff@employees.example');
    await api()
      .put(`/api/t/${slug}/employees/${staff.id}`)
      .set('Cookie', ownerCookie)
      .send({ displayName: 'Jana Prodavačka', email: 'staff@employees.example', role: 'STAFF', password: '' })
      .expect(200);
    await api()
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'staff@employees.example', password: 'Test1234!' })
      .expect(200);
    await api()
      .put(`/api/t/${slug}/employees/${staff.id}`)
      .set('Cookie', ownerCookie)
      .send({
        displayName: 'Jana Prodavačka',
        email: 'staff@employees.example',
        role: 'STAFF',
        password: 'NoveHeslo99',
      })
      .expect(200);
    await api()
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'staff@employees.example', password: 'Test1234!' })
      .expect(401);
    await api()
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'staff@employees.example', password: 'NoveHeslo99' })
      .expect(200);
  });

  it('removes an employee: no login, hidden from the list, history row kept', async () => {
    const list = await api().get(`/api/t/${slug}/employees`).set('Cookie', ownerCookie).expect(200);
    const lucie = list.body.find((row: { email: string }) => row.email === 'lucie@employees.example');
    const lucieCookie = await login(app, slug, 'lucie@employees.example', 'Heslo1234');

    await api().delete(`/api/t/${slug}/employees/${lucie.id}`).set('Cookie', ownerCookie).send({}).expect(204);
    await api().get(`/api/t/${slug}/auth/me`).set('Cookie', lucieCookie).expect(401);
    await api()
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'lucie@employees.example', password: 'Heslo1234' })
      .expect(401);
    const after = await api().get(`/api/t/${slug}/employees`).set('Cookie', ownerCookie).expect(200);
    expect(after.body.some((row: { id: string }) => row.id === lucie.id)).toBe(false);
    const row = await db.select().from(users).where(eq(users.id, lucie.id));
    expect(row[0].isActive).toBe(false);
    await api().delete(`/api/t/${slug}/employees/${lucie.id}`).set('Cookie', ownerCookie).send({}).expect(404);
  });

  it('restores a removed employee when the owner adds the same e-mail again', async () => {
    const restored = await api()
      .post(`/api/t/${slug}/employees`)
      .set('Cookie', ownerCookie)
      .send({ displayName: 'Lucie Nová', email: 'lucie@employees.example', role: 'STAFF', password: 'Jine1234!' })
      .expect(201);
    expect(restored.body.role).toBe('STAFF');
    await api()
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'lucie@employees.example', password: 'Jine1234!' })
      .expect(200);
  });

  it('does not manage owners, customers or employees of another tenant', async () => {
    const owners = await db.select().from(users).where(eq(users.email, 'owner@employees.example'));
    await api()
      .put(`/api/t/${slug}/employees/${owners[0].id}`)
      .set('Cookie', ownerCookie)
      .send({ displayName: 'Majitel', email: 'owner@employees.example', role: 'STAFF' })
      .expect(404);
    await api().delete(`/api/t/${slug}/employees/${owners[0].id}`).set('Cookie', ownerCookie).send({}).expect(404);
    await api().delete(`/api/t/${slug}/employees/${otherEmployeeId}`).set('Cookie', ownerCookie).send({}).expect(404);
    await api().delete(`/api/t/${slug}/employees/not-a-uuid`).set('Cookie', ownerCookie).send({}).expect(400);
    expect(otherSlug).not.toBe(slug);
  });
});
