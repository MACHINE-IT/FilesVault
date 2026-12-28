import { StandardSchemaValidationPipe, VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { MAX_BODY_BYTES, guardAuthRequest } from './common/auth-request.js';
import type { Env } from './config/env.js';
import { AUTH_BASE_PATH, type Auth } from './modules/auth/auth.factory.js';
import { AUTH } from './modules/auth/auth.tokens.js';

/**
 * Everything that sits around the controllers, in one place so the real server and the tests run the same pipeline.
 * The app must be created with `bodyParser: false`: Better Auth reads its own request bodies, so its routes
 * go in before the JSON parser.
 */
export function configureApp(app: NestExpressApplication, env: Env): void {
  // How many proxies in front of the API may be believed about the client's address (rate limiting, audit log).
  // Production must say (env.ts): too high lets a client forge its address, too low puts everyone in one bucket.
  app.set('trust proxy', env.TRUSTED_PROXY_HOPS ?? 1);
  app.disable('x-powered-by');

  app.use(helmet());
  app.enableCors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  });

  // Sign-up, sign-in, 2FA and the rest of Better Auth live under /api/auth (not versioned: the web client owns that path).
  const auth = app.get<Auth>(AUTH);
  app.getHttpAdapter().getInstance().all(`${AUTH_BASE_PATH}/*splat`, guardAuthRequest, toNodeHandler(auth));
  app.useBodyParser('json', { limit: MAX_BODY_BYTES });

  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  // Validate every body, query and param against its Zod schema. Unknown fields fail because the schemas are strict.
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
}
