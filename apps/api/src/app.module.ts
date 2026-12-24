import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { loadEnv } from './config/env.js';
import { HealthController } from './health/health.controller.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { FoldersModule } from './modules/folders/folders.module.js';
import { MeModule } from './modules/me/me.module.js';

const env = loadEnv();

@Module({
  imports: [
    // Global baseline: 100 requests/minute per client. Tighten per route for auth and uploads.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
    MongooseModule.forRoot(env.MONGODB_URI),
    AuthModule,
    MeModule,
    FoldersModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
