import { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { APP_CONFIG } from '../../src/config';

export async function createTestApp(extra?: { controllers?: Type[] }): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: extra?.controllers ?? [],
  }).compile();

  const app = moduleRef.createNestApplication();
  configureApp(app, app.get(APP_CONFIG));
  await app.init();
  return app;
}
