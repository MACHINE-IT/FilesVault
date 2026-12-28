import type { NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureApp } from './app.setup.js';
import { loadEnv } from './config/env.js';

async function bootstrap() {
  const env = loadEnv();
  // Better Auth reads its own request bodies, see app.setup.ts. Nest types these options as a class, hence the rule exception.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  const options: NestApplicationOptions = { bodyParser: false };
  const app = await NestFactory.create<NestExpressApplication>((await import('./app.module.js')).AppModule, options);
  configureApp(app, env);

  if (env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder().setTitle('FilesVault API').setVersion('1').build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  await app.listen(env.PORT);
}

await bootstrap();
