import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { haveIBeenPwned } from 'better-auth/plugins/haveibeenpwned';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, emailSchema } from '@lifevault/shared';
import type { Db, MongoClient } from 'mongodb';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import type { MailService } from '../mail/mail.service.js';
import type { LockoutService } from './lockout.service.js';
import type { PasswordSealService } from './password-seal.js';
import { hashPassword, verifyPassword } from './password.js';

export const AUTH_BASE_PATH = '/api/auth';

export interface AuthDeps {
  env: Env;
  client: MongoClient;
  db: Db;
  mail: MailService;
  lockout: LockoutService;
  seal: PasswordSealService;
  /** Runs once for every new account, however it was created. */
  onUserCreated: (userId: string) => Promise<void>;
  /** Removes everything the app stores about the person. Runs after the account itself is gone. */
  onUserDeleted: (userId: string) => Promise<void>;
  /** Tests turn the limits off so they can sign in many times quickly. Production always has them on. */
  rateLimit?: boolean;
}

const bodyWithEmail = z.object({ email: emailSchema });

const minutes = (ms: number) => Math.max(1, Math.ceil(ms / 60_000));

/**
 * Better Auth for LifeVault. Decisions (see docs/backend-architecture.md, "Accounts and sessions"):
 * - Sessions are rows in MongoDB, referenced by a signed httpOnly cookie. Nothing is cached, so a revoked session stops working at once.
 * - Passwords: Argon2id, 12 to 128 characters.
 * - Email must be verified before the first sign-in, and sign-up gives the same answer for new and existing addresses.
 * - Accounts are never linked automatically: a Google sign-in cannot take over a password account (OWASP: account pre-hijacking).
 */
export function createAuth(deps: AuthDeps) {
  const { env, mail, lockout, seal } = deps;
  const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null;
  const isProduction = env.NODE_ENV === 'production';

  return betterAuth({
    appName: 'LifeVault',
    baseURL: env.WEB_ORIGIN,
    basePath: AUTH_BASE_PATH,
    secret: env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(deps.db, { client: deps.client }),
    trustedOrigins: [env.WEB_ORIGIN],

    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      requireEmailVerification: true,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      password: { hash: hashPassword, verify: verifyPassword },
      sendResetPassword: ({ user, url }) => mail.sendPasswordReset(user, url),
      onPasswordReset: ({ user }) => mail.sendPasswordChanged(user),
      onExistingUserSignUp: ({ user }) => mail.sendSignUpAttempt(user),
    },

    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: ({ user, url }) => mail.sendVerification(user, withVerifiedLanding(url)),
    },

    ...(google ? { socialProviders: { google: { ...google, prompt: 'select_account' as const } } } : {}),
    account: { accountLinking: { enabled: false } },

    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: false },
    },

    user: {
      deleteUser: {
        enabled: true,
        afterDelete: (user) => deps.onUserDeleted(user.id),
      },
    },

    advanced: {
      cookiePrefix: 'lifevault',
      useSecureCookies: isProduction,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', secure: isProduction },
      ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
    },

    rateLimit: {
      enabled: deps.rateLimit ?? true,
      storage: 'database',
      window: 60,
      max: 60,
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-up/email': { window: 3600, max: 10 },
        '/request-password-reset': { window: 3600, max: 5 },
        '/reset-password': { window: 900, max: 10 },
        '/send-verification-email': { window: 3600, max: 5 },
        '/change-password': { window: 900, max: 10 },
        '/delete-user': { window: 900, max: 5 },
        '/two-factor/verify-totp': { window: 900, max: 8 },
        '/two-factor/verify-backup-code': { window: 900, max: 8 },
        '/two-factor/enable': { window: 900, max: 10 },
        '/two-factor/disable': { window: 900, max: 10 },
        '/two-factor/generate-backup-codes': { window: 900, max: 10 },
      },
    },

    plugins: [
      twoFactor({
        issuer: 'LifeVault',
        totpOptions: { digits: 6, period: 30 },
        backupCodeOptions: { amount: 10, length: 10 },
      }),
      // Refuses new passwords found in known breaches. Only 5 characters of a SHA-1 hash leave the server.
      haveIBeenPwned({
        enabled: env.PASSWORD_BREACH_CHECK === 'on',
        customPasswordCompromisedMessage: 'This password has appeared in a data breach. Choose a different one.',
      }),
    ],

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // Outside requests carry `request` and must send passwords sealed. The API's own `auth.api` calls do not.
        const opened = ctx.request ? seal.openFields(ctx.body) : null;
        if (opened === false) {
          throw new APIError('BAD_REQUEST', { code: 'PASSWORD_NOT_SEALED', message: 'Could not send your password securely. Please try again.' });
        }

        const body = bodyWithEmail.safeParse(ctx.body);
        if (ctx.path === '/sign-in/email' && body.success) {
          const wait = await lockout.lockedForMs(body.data.email);
          if (wait > 0) {
            throw new APIError('TOO_MANY_REQUESTS', {
              code: 'ACCOUNT_LOCKED',
              message: `Too many sign-in attempts. Try again in ${String(minutes(wait))} minutes, or reset your password.`,
            });
          }
        }
        // Hands the opened password to Better Auth in place of the sealed one.
        return opened ? { context: { body: opened } } : undefined;
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/email') return;
        const body = bodyWithEmail.safeParse(ctx.body);
        if (!body.success) return;
        const returned: unknown = ctx.context.returned;
        if (returned instanceof APIError) {
          // Only a wrong password counts. A correct password on an unverified address (403) does not.
          if (returned.statusCode === 401) await lockout.recordFailure(body.data.email);
          return;
        }
        await lockout.clear(body.data.email);
      }),
    },

    databaseHooks: {
      user: { create: { after: async (user) => deps.onUserCreated(user.id) } },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * A link made while signing in has no landing page of its own (the sign-in screen sends none, so it can carry on
 * to the page the person asked for), and the library then falls back to "/". Give it the same landing as sign-up.
 */
function withVerifiedLanding(url: string): string {
  const link = new URL(url);
  const landing = link.searchParams.get('callbackURL');
  if (landing === null || landing === '/') link.searchParams.set('callbackURL', '/email-verified');
  return link.toString();
}
