import { INestApplication } from '@nestjs/common';
import request from 'supertest';

export async function login(app: INestApplication, slug: string, email: string, password: string): Promise<string> {
  const response = await request(app.getHttpServer()).post(`/api/t/${slug}/auth/login`).send({ email, password });
  if (response.status !== 200) {
    throw new Error(`Login failed with ${response.status}: ${JSON.stringify(response.body)}`);
  }
  const header = response.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : [header];
  const sessionCookie = cookies.find((cookie) => cookie.startsWith('bakery_sid='));
  if (!sessionCookie) {
    throw new Error('Session cookie is missing.');
  }
  return sessionCookie.split(';')[0];
}
