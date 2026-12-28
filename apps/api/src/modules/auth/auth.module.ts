import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { loadEnv, type Env } from '../../config/env.js';
import { LoginAttempt, LoginAttemptSchema } from '../../database/login-attempt.schema.js';
import { ReauthStamp, ReauthStampSchema } from '../../database/reauth-stamp.schema.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuditService } from '../audit/audit.service.js';
import { FoldersModule } from '../folders/folders.module.js';
import { MailModule } from '../mail/mail.module.js';
import { MailService } from '../mail/mail.service.js';
import { AccountDataService } from './account-data.service.js';
import { AuthGuard } from './auth.guard.js';
import { createAuth } from './auth.factory.js';
import { ensureAuthIndexes } from './auth.indexes.js';
import { APP_ENV, AUTH, AUTH_SECRET } from './auth.tokens.js';
import { LockoutService } from './lockout.service.js';
import { PasswordSealService } from './password-seal.js';
import { PublicConfigController } from './public-config.controller.js';
import { ReauthService } from './reauth.service.js';

@Module({
  imports: [
    MailModule,
    AuditModule,
    FoldersModule,
    MongooseModule.forFeature([
      { name: LoginAttempt.name, schema: LoginAttemptSchema },
      { name: ReauthStamp.name, schema: ReauthStampSchema },
    ]),
  ],
  controllers: [PublicConfigController],
  providers: [
    { provide: APP_ENV, useFactory: (): Env => loadEnv() },
    { provide: AUTH_SECRET, inject: [APP_ENV], useFactory: (env: Env) => env.BETTER_AUTH_SECRET },
    LockoutService,
    PasswordSealService,
    ReauthService,
    AccountDataService,
    {
      provide: AUTH,
      inject: [APP_ENV, getConnectionToken(), MailService, LockoutService, AccountDataService, PasswordSealService, AuditService],
      useFactory: async (env: Env, connection: Connection, mail: MailService, lockout: LockoutService, data: AccountDataService, seal: PasswordSealService, audit: AuditService) => {
        const db = connection.getClient().db(connection.name);
        await ensureAuthIndexes(db);
        return createAuth({
          env,
          client: connection.getClient(),
          db,
          mail,
          lockout,
          seal,
          audit,
          onUserCreated: (id) => data.provision(id),
          onUserDeleted: (id) => data.erase(id),
          rateLimit: env.NODE_ENV !== 'test',
        });
      },
    },
    // Deny by default: after the rate limit, before any controller.
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [AUTH, APP_ENV, ReauthService, PasswordSealService],
})
export class AuthModule {}
