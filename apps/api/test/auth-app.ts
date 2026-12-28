import { constants, createCipheriv, createHmac, createPrivateKey, createPublicKey, generateKeyPairSync, publicEncrypt, randomBytes } from 'node:crypto';
import type { NestApplicationOptions } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PASSWORD_FIELDS, SEALED_PREFIX } from '@filesvault/shared';
import { Test } from '@nestjs/testing';
import type { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import { configureApp } from '../src/app.setup.js';
import { loadEnv, type Env } from '../src/config/env.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { APP_ENV } from '../src/modules/auth/auth.tokens.js';
import { FoldersModule } from '../src/modules/folders/folders.module.js';
import { MailProvider, type MailMessage } from '../src/modules/mail/mail.provider.js';
import { MeModule } from '../src/modules/me/me.module.js';

export const ORIGIN = 'http://localhost:3000';
export const PASSWORD = 'correct horse battery staple';
const PRIVATE_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');

/** Collects every email instead of sending it, so tests can follow the links. */
export class CapturedMail extends MailProvider {
  sent: MailMessage[] = [];
  send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }
  /** The last link in the last message to this address. */
  linkTo(email: string): string {
    const message = [...this.sent].reverse().find((m) => m.to === email);
    const link = message ? /https?:\/\/\S+/.exec(message.text)?.[0] : undefined;
    if (!link) throw new Error(`No email with a link was sent to ${email}`);
    return link;
  }
  count(email: string): number {
    return this.sent.filter((m) => m.to === email).length;
  }
}

export interface TestApp {
  app: NestExpressApplication;
  mail: CapturedMail;
  env: Env;
  /** A browser: keeps cookies between requests and always sends the right Origin. */
  browser: () => Browser;
  close: () => Promise<void>;
}

export type Browser = ReturnType<typeof makeBrowser>;

export async function startApp(mongo: MongoMemoryReplSet, overrides: NodeJS.ProcessEnv = {}): Promise<TestApp> {
  const env = loadEnv({
    NODE_ENV: 'test',
    WEB_ORIGIN: ORIGIN,
    MONGODB_URI: mongo.getUri('auth-test'),
    BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-0123456789',
    PASSWORD_PRIVATE_KEY: PRIVATE_KEY,
    // No calls to outside services from tests. The breach check has its own test.
    PASSWORD_BREACH_CHECK: 'off',
    ...overrides,
  });
  const mail = new CapturedMail();
  const moduleRef = await Test.createTestingModule({ imports: [MongooseModule.forRoot(env.MONGODB_URI), AuthModule, MeModule, FoldersModule] })
    .overrideProvider(APP_ENV)
    .useValue(env)
    .overrideProvider(MailProvider)
    .useValue(mail)
    .compile();
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- Nest types these options as a class
  const options: NestApplicationOptions = { bodyParser: false };
  const app = moduleRef.createNestApplication<NestExpressApplication>(options);
  configureApp(app, env);
  await app.init();
  return { app, mail, env, browser: () => makeBrowser(app), close: () => app.close() };
}

/** Encrypts the password fields of a body the way the web app does. */
export function seal(app: NestExpressApplication, body: object, at = Date.now()): object {
  const fields = PASSWORD_FIELDS.filter((field) => field in body);
  if (fields.length === 0) return body;
  const { PASSWORD_PRIVATE_KEY } = app.get<Env>(APP_ENV);
  const key = createPublicKey(createPrivateKey({ key: Buffer.from(PASSWORD_PRIVATE_KEY, 'base64'), format: 'der', type: 'pkcs8' }));
  const stamp = { t: at, n: randomBytes(16).toString('base64url') };
  const sealed = new Map<string, unknown>(Object.entries(body));
  for (const field of fields) {
    const aesKey = randomBytes(32);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', aesKey, iv);
    cipher.setAAD(Buffer.from(field));
    const data = Buffer.concat([cipher.update(JSON.stringify({ v: sealed.get(field), ...stamp })), cipher.final(), cipher.getAuthTag()]);
    const wrapped = publicEncrypt({ key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, aesKey);
    sealed.set(field, [SEALED_PREFIX, ...[wrapped, iv, data].map((part) => part.toString('base64url'))].join('.'));
  }
  return Object.fromEntries(sealed);
}

function makeBrowser(app: NestExpressApplication) {
  const agent = request.agent(app.getHttpServer());
  const withOrigin = (t: request.Test) => t.set('Origin', ORIGIN);
  return {
    agent,
    get: (path: string) => withOrigin(agent.get(path)),
    post: (path: string, body?: object) => withOrigin(agent.post(path)).send(seal(app, body ?? {})),
    patch: (path: string, body: object) => withOrigin(agent.patch(path)).send(seal(app, body)),
    del: (path: string, body?: object) => withOrigin(agent.delete(path)).send(body && seal(app, body)),
    /** Follows an email link as a browser would: path and query only. */
    follow: (link: string) => {
      const url = new URL(link);
      return withOrigin(agent.get(url.pathname + url.search));
    },
  };
}

/** Creates a verified, signed-in person. */
export async function signedUp(t: TestApp, email: string, name = 'Test Person') {
  const b = t.browser();
  await b.post('/api/auth/sign-up/email', { name, email, password: PASSWORD, callbackURL: '/dashboard' }).expect(200);
  await b.follow(t.mail.linkTo(email));
  return b;
}

// ---- TOTP (RFC 6238, SHA-1, 6 digits, 30 seconds) so tests can act as the authenticator app ----

function base32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of input.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function totpCode(totpUri: string, atMs = Date.now()): string {
  const secret = new URL(totpUri).searchParams.get('secret');
  if (!secret) throw new Error('No secret in the TOTP link');
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(atMs / 30_000)));
  const hmac = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = (hmac.at(-1) ?? 0) & 0x0f;
  const value = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, '0');
}
