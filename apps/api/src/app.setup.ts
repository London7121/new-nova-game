import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';

import { API_BASE_PATH, IDEMPOTENCY_KEY_HEADER, REQUEST_ID_HEADER } from '@afterworld/shared';

import { APP_CONFIG, type AppConfig } from './config/config.module.js';
import { APP_VERSION } from './version.js';

/** Applies HTTP-level configuration shared by main.ts and e2e tests. */
export function configureApp(app: NestExpressApplication): AppConfig {
  const config = app.get<AppConfig>(APP_CONFIG);

  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);

  app.useLogger(app.get(Logger));
  app.setGlobalPrefix(API_BASE_PATH.replace(/^\//, ''));
  app.enableShutdownHooks();
  app.enableCors({
    origin: [config.WEB_APP_ORIGIN],
    allowedHeaders: ['content-type', 'authorization', IDEMPOTENCY_KEY_HEADER, REQUEST_ID_HEADER],
    exposedHeaders: [REQUEST_ID_HEADER],
  });

  if (config.NODE_ENV !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('AFTERWORLD API')
        .setVersion(APP_VERSION)
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }

  return config;
}
