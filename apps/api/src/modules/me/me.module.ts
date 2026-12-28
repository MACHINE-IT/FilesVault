import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FoldersModule } from '../folders/folders.module.js';
import { MeController } from './me.controller.js';

@Module({ imports: [AuthModule, FoldersModule], controllers: [MeController] })
export class MeModule {}
