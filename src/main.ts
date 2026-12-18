import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { join } from 'path';
import helmet from 'helmet';

import { AppModule } from './app.module';
import type { Env } from './config/env.schema';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<Env, true>);

  // Trust Render / reverse proxy headers so req.ip and secure cookies work.
  if (config.get('NODE_ENV', { infer: true }) === 'production') {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }

  const express = (await import('express')).default;
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));
  app.setGlobalPrefix('api/v1');
  app.use(helmet());
  app.use(cookieParser());
  // Uploaded files (profile/business image+video). Production: object storage/CDN.
  // CORP must allow cross-origin here: helmet defaults to same-origin,
  // which blocks the frontend (different origin/port) from loading
  // profile/business images in <img> tags.
  app.use(
    '/uploads',
    (await import('express')).static(join(process.cwd(), config.get('UPLOAD_DIR', { infer: true })), {
      setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
    }),
  );
  app.enableCors({
    origin: config
      .get('CORS_ORIGINS', { infer: true })
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  // Swagger is a development aid: never expose API docs in production.
  if (config.get('NODE_ENV', { infer: true }) !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('BechaKena API')
      .setDescription('বেচাকেনা — e-commerce ও দোকানের হিসাব ব্যবস্থাপনা API')
      .setVersion('1.0')
      .addCookieAuth(config.get('ACCESS_TOKEN_COOKIE', { infer: true }))
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  }

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
}

void bootstrap();
