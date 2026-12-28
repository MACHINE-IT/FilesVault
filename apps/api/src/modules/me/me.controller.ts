import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Inject, NotFoundException, Param, Patch, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { MAX_PASSWORD_LENGTH, objectIdSchema, updateProfileSchema, verifyPasswordSchema, type MeDto, type SessionDto } from '@filesvault/shared';
import { fromNodeHeaders } from 'better-auth/node';
import { APIError } from 'better-auth/api';
import type { Request } from 'express';
import type { Auth } from '../auth/auth.factory.js';
import { AUTH } from '../auth/auth.tokens.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { FreshSession } from '../auth/fresh-session.decorator.js';
import { describeDevice } from '../auth/device.js';
import { PasswordSealService } from '../auth/password-seal.js';
import { REAUTH_MS, ReauthService } from '../auth/reauth.service.js';
import { FoldersService } from '../folders/folders.service.js';

const SIGNED_IN_FRESHLY = 'For your safety, sign out and sign in again, then retry.';

/** The signed-in person: profile, devices, password check and data export. Everything is about the caller only. */
@Controller('me')
export class MeController {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    private readonly reauth: ReauthService,
    private readonly folders: FoldersService,
    private readonly seal: PasswordSealService,
  ) {}

  @Get()
  async me(@CurrentUser() user: AuthUser, @Req() request: Request): Promise<MeDto> {
    return this.toDto(user, await this.hasPassword(request));
  }

  @Patch()
  async update(@CurrentUser() user: AuthUser, @Body({ schema: updateProfileSchema }) body: { name: string }, @Req() request: Request): Promise<MeDto> {
    await this.auth.api.updateUser({ headers: fromNodeHeaders(request.headers), body: { name: body.name } });
    return this.toDto({ ...user, name: body.name }, await this.hasPassword(request));
  }

  /**
   * Checks the password and remembers it for five minutes, for routes marked @FreshSession().
   * People without a password (Google only) pass when they signed in within the last five minutes.
   */
  @Post('verify-password')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async verifyPassword(@CurrentUser() user: AuthUser, @Body({ schema: verifyPasswordSchema }) body: { password: string }, @Req() request: Request): Promise<void> {
    if (await this.hasPassword(request)) {
      const opened = this.seal.openFields(body);
      if (!opened) throw new BadRequestException({ code: 'PASSWORD_NOT_SEALED', message: 'Could not send your password securely. Please try again.' });
      // An over-long value is simply a wrong password; do not spend a hash on it.
      const password = String(opened.password).slice(0, MAX_PASSWORD_LENGTH + 1);
      try {
        await this.auth.api.verifyPassword({ headers: fromNodeHeaders(request.headers), body: { password } });
      } catch (error) {
        if (error instanceof APIError) throw new BadRequestException({ code: 'WRONG_PASSWORD', message: 'That password is not right. Try again.' });
        throw error;
      }
    } else if (Date.now() - user.sessionCreatedAt.getTime() > REAUTH_MS) {
      throw new BadRequestException({ code: 'REAUTH_REQUIRED', message: SIGNED_IN_FRESHLY });
    }
    await this.reauth.stamp(user.sessionId);
  }

  @Get('sessions')
  async sessions(@CurrentUser() user: AuthUser, @Req() request: Request): Promise<SessionDto[]> {
    const found = await this.auth.api.listSessions({ headers: fromNodeHeaders(request.headers) });
    return found
      .map((s) => ({ id: s.id, device: describeDevice(s.userAgent), lastActiveAt: s.updatedAt.toISOString(), current: s.token === user.sessionToken }))
      .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
  }

  /** The current session cannot be ended here: that is "Sign out". Session tokens never leave the server. */
  @Delete('sessions/:id')
  @HttpCode(204)
  @FreshSession()
  async endSession(@CurrentUser() user: AuthUser, @Param('id', { schema: objectIdSchema }) id: string, @Req() request: Request): Promise<void> {
    const headers = fromNodeHeaders(request.headers);
    const target = (await this.auth.api.listSessions({ headers })).find((s) => s.id === id);
    if (!target) throw new NotFoundException('Session not found');
    if (target.token === user.sessionToken) throw new BadRequestException('Use Sign out to end this session.');
    await this.auth.api.revokeSession({ headers, body: { token: target.token } });
    await this.reauth.forget(target.id);
  }

  @Delete('sessions')
  @HttpCode(204)
  @FreshSession()
  async endOtherSessions(@Req() request: Request): Promise<void> {
    await this.auth.api.revokeOtherSessions({ headers: fromNodeHeaders(request.headers) });
  }

  /** Everything stored about the person, as JSON. Files themselves are not included. */
  @Get('export')
  @FreshSession()
  async export(@CurrentUser() user: AuthUser, @Req() request: Request) {
    return {
      exportedAt: new Date().toISOString(),
      profile: this.toDto(user, await this.hasPassword(request)),
      folders: await this.folders.list(user.id),
    };
  }

  private async hasPassword(request: Request): Promise<boolean> {
    const accounts = await this.auth.api.listUserAccounts({ headers: fromNodeHeaders(request.headers) });
    return accounts.some((a) => a.providerId === 'credential');
  }

  private toDto(user: AuthUser, hasPassword: boolean): MeDto {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      twoFactorEnabled: user.twoFactorEnabled,
      hasPassword,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
