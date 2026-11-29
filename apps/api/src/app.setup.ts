import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { jsonOnlyMiddleware } from './common/json-only.middleware';
import { AppConfig } from './config';

export function configureApp(app: INestApplication, config: AppConfig): void {
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.getHttpAdapter().getInstance().set('trust proxy', true);
  app.use(jsonOnlyMiddleware);
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
}
