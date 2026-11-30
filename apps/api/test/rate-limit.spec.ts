import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant } from './helpers/fixtures';
import { RateLimitGuard } from '../src/common/rate-limit.guard';
import { createTestApp } from './helpers/app';

describe('rate limiting', () => {
  const db = getTestDb();
  let app: INestApplication;
  let slug: string;

  beforeAll(async () => {
    process.env.RATE_LIMIT_ENABLED = 'true';
    app = await createTestApp();
    const tenant = await createBareTenant(db, {
      users: [{ email: 'limit@test.example', role: 'OWNER' }],
    });
    slug = tenant.slug;
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('rejects the 11th failed login within a minute', async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await request(app.getHttpServer())
        .post(`/api/t/${slug}/auth/login`)
        .send({ email: 'limit@test.example', password: 'wrong-password' })
        .expect(401);
    }

    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/login`)
      .send({ email: 'limit@test.example', password: 'wrong-password' })
      .expect(429);
    expect(response.body.error.code).toBe('RATE_LIMITED');
  });

  it('does not let a spoofed forwarding header bypass the login limit', async () => {
    const appWithFreshWindows = await createTestApp();
    try {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await request(appWithFreshWindows.getHttpServer())
          .post(`/api/t/${slug}/auth/login`)
          .set('X-Forwarded-For', `198.51.100.${attempt}`)
          .send({ email: 'limit@test.example', password: 'wrong-password', phone: `60000000${attempt}` })
          .expect(401);
      }

      const response = await request(appWithFreshWindows.getHttpServer())
        .post(`/api/t/${slug}/auth/login`)
        .set('X-Forwarded-For', '198.51.100.250')
        .send({ email: 'limit@test.example', password: 'wrong-password', phone: '60000000999' })
        .expect(429);
      expect(response.body.error.code).toBe('RATE_LIMITED');

      await request(appWithFreshWindows.getHttpServer())
        .post(`/api/t/${slug}/auth/login`)
        .set('X-Forwarded-For', '198.51.100.251')
        .send({ email: 'other@test.example', password: 'wrong-password' })
        .expect(401);
    } finally {
      await appWithFreshWindows.close();
    }
  });

  it('evicts expired rate-limit windows instead of growing forever', () => {
    const guard = new RateLimitGuard(
      { get: () => ({ name: 'sweep', limit: 1000, clientLimit: 1000, windowSeconds: 0, identityFields: ['email'] }) } as never,
      { RATE_LIMIT_ENABLED: true } as never,
    );
    for (let index = 0; index < 1200; index += 1) {
      guard.canActivate({
        getHandler: () => class TestHandler {},
        switchToHttp: () => ({
          getRequest: () => ({
            params: { slug: 'sweep' },
            body: { email: `user${index}@example.com` },
            socket: { remoteAddress: `10.0.${Math.floor(index / 250)}.${index % 250}` },
          }),
        }),
      } as never);
    }
    const windows = (guard as unknown as { windows: Map<string, unknown> }).windows;
    expect(windows.size).toBeLessThan(512);
  });

  it('does not let a spoofed forwarding header bypass the registration limit', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app.getHttpServer())
        .post(`/api/t/${slug}/auth/register`)
        .set('X-Forwarded-For', `203.0.113.${attempt}`)
        .send({ email: 'spam@test.example', phone: '731 000 111', password: 'short', consent: true })
        .expect(400);
    }

    const response = await request(app.getHttpServer())
      .post(`/api/t/${slug}/auth/register`)
      .set('X-Forwarded-For', '203.0.113.250')
      .send({ email: 'spam@test.example', phone: '731 000 111', password: 'short', consent: true })
      .expect(429);
    expect(response.body.error.code).toBe('RATE_LIMITED');
  });
});
