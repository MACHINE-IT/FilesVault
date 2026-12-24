import { type CanActivate, type ExecutionContext, ForbiddenException, HttpException, HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { fromNodeHeaders } from 'better-auth/node';
import type { Env } from '../../config/env.js';
import { IS_PUBLIC_KEY } from '../../common/public.decorator.js';
import type { Auth } from './auth.factory.js';
import { APP_ENV, AUTH } from './auth.tokens.js';
import type { AuthedRequest } from './current-user.decorator.js';
import { REQUIRES_FRESH_KEY } from './fresh-session.decorator.js';
import { ReauthService } from './reauth.service.js';

const READ_ONLY = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Deny by default. Every route needs a valid session unless it is marked @Public().
 * Also the CSRF defence for cookie clients: SameSite=Lax cookies, an Origin check on every change,
 * and JSON only for request bodies.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly reauth: ReauthService,
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(APP_ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    this.checkRequestOrigin(request);

    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, targets)) return true;

    const found = await this.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!found) throw new UnauthorizedException('Sign in to continue.');
    request.user = {
      id: found.user.id,
      name: found.user.name,
      email: found.user.email,
      emailVerified: found.user.emailVerified,
      twoFactorEnabled: found.user.twoFactorEnabled === true,
      createdAt: found.user.createdAt,
      sessionId: found.session.id,
      sessionToken: found.session.token,
      sessionCreatedAt: found.session.createdAt,
    };

    if (this.reflector.getAllAndOverride<boolean | undefined>(REQUIRES_FRESH_KEY, targets) && !(await this.reauth.isFresh(found.session.id))) {
      throw new HttpException({ code: 'REAUTH_REQUIRED', message: 'Confirm your password to continue.' }, HttpStatus.FORBIDDEN);
    }
    return true;
  }

  private checkRequestOrigin(request: AuthedRequest): void {
    if (READ_ONLY.has(request.method)) return;
    const origin = request.headers.origin;
    // Browsers always send Origin on a cross-site change. A missing one means a script or tool, which has no cookie to abuse.
    if (origin !== undefined && origin !== this.env.WEB_ORIGIN) throw new ForbiddenException('Request not allowed from this origin.');
    if (request.headers['sec-fetch-site'] === 'cross-site') throw new ForbiddenException('Request not allowed from this origin.');
    const hasBody = Number(request.headers['content-length'] ?? 0) > 0 || request.headers['transfer-encoding'] !== undefined;
    if (hasBody && !request.is('application/json')) {
      throw new HttpException('Send JSON.', HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    }
  }
}
