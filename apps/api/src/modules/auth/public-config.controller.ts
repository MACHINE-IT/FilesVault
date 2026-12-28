import { Controller, Get, Inject } from '@nestjs/common';
import { Public } from '../../common/public.decorator.js';
import type { Env } from '../../config/env.js';
import { APP_ENV } from './auth.tokens.js';

/** What the sign-in screens need to know before anyone is signed in. Nothing secret. */
@Controller('public-config')
export class PublicConfigController {
  constructor(@Inject(APP_ENV) private readonly env: Env) {}

  @Public()
  @Get()
  get(): { googleSignIn: boolean } {
    return { googleSignIn: this.env.GOOGLE_CLIENT_ID !== undefined };
  }
}
