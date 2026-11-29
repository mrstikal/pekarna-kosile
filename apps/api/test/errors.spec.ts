import { Body, Controller, Get, INestApplication, Post } from '@nestjs/common';
import request from 'supertest';
import { z } from 'zod';
import { AppError } from '../src/common/errors';
import { ZodValidationPipe } from '../src/common/zod-validation.pipe';
import { createTestApp } from './helpers/app';

const NumberBody = z.object({ n: z.number() });

@Controller('t/:slug/test-errors')
class TestErrorsController {
  @Post('validation')
  validation(@Body(new ZodValidationPipe(NumberBody)) body: { n: number }): { n: number } {
    return body;
  }

  @Post('echo')
  echo(@Body() body: unknown): unknown {
    return body;
  }

  @Get('not-found')
  notFound(): never {
    throw AppError.notFound('Výrobek');
  }

  @Get('crash')
  crash(): never {
    throw new Error('x');
  }
}

describe('error format', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [TestErrorsController] });
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns VALIDATION_ERROR details for an invalid body', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/t/x/test-errors/validation')
      .send({ n: 'not-a-number' })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.message).toBe('Zadané údaje nejsou platné.');
    expect(response.body.error.details).toEqual([expect.objectContaining({ path: 'n' })]);
  });

  it('maps AppError.notFound to 404 NOT_FOUND', async () => {
    const response = await request(app.getHttpServer()).get('/api/t/x/test-errors/not-found').expect(404);
    expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Výrobek nebyl nalezen.' } });
  });

  it('maps an unknown error to 500 INTERNAL', async () => {
    const response = await request(app.getHttpServer()).get('/api/t/x/test-errors/crash').expect(500);
    expect(response.body.error.code).toBe('INTERNAL');
    expect(response.body.error.message).toBe('Nastala neočekávaná chyba.');
  });

  it('rejects a non-JSON POST with 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/t/x/test-errors/echo')
      .set('Content-Type', 'text/plain')
      .send('hello')
      .expect(415);
    expect(response.body).toEqual({
      error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Požadavek musí být ve formátu JSON.' },
    });
  });

  it('maps an unknown route to 404 NOT_FOUND', async () => {
    const response = await request(app.getHttpServer()).get('/api/does-not-exist').expect(404);
    expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Požadovaný zdroj nebyl nalezen.' } });
  });
});
