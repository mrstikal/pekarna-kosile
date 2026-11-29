import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant } from './helpers/fixtures';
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
});
