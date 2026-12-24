import { createHash } from 'node:crypto';
import type { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PasswordSealService } from '../src/modules/auth/password-seal.js';
import { ORIGIN, PASSWORD, seal, signedUp, startApp, type TestApp } from './auth-app.js';
import { startMongo } from './mongo.js';

let mongo: MongoMemoryReplSet;
let t: TestApp;

beforeAll(async () => {
  mongo = await startMongo();
  t = await startApp(mongo);
});
afterAll(async () => {
  await t.close();
  await mongo.stop();
});
afterEach(() => vi.unstubAllGlobals());

const signIn = (b: ReturnType<TestApp['browser']>, body: object) => b.agent.post('/api/auth/sign-in/email').set('Origin', ORIGIN).send(body);

describe('sealed passwords', () => {
  it('refuses a plain password and accepts a sealed one once only', async () => {
    const email = 'seal@example.com';
    await signedUp(t, email);
    const plain = await signIn(t.browser(), { email, password: PASSWORD }).expect(400);
    expect(plain.body).toMatchObject({ code: 'PASSWORD_NOT_SEALED' });

    const captured = seal(t.app, { email, password: PASSWORD });
    await signIn(t.browser(), captured).expect(200);
    const replay = await signIn(t.browser(), captured).expect(400);
    expect(replay.body).toMatchObject({ code: 'PASSWORD_NOT_SEALED' });
  });

  it('refuses plain passwords when signing up and confirming', async () => {
    const b = await signedUp(t, 'plain@example.com');
    await t.browser().agent.post('/api/auth/sign-up/email').set('Origin', ORIGIN).send({ name: 'A', email: 'other@example.com', password: PASSWORD }).expect(400);
    await b.agent.post('/api/v1/me/verify-password').set('Origin', ORIGIN).send({ password: PASSWORD }).expect(400);
    await b.post('/api/v1/me/verify-password', { password: PASSWORD }).expect(204);
  });

  it('rejects old, future, tampered and moved values', () => {
    const service = t.app.get(PasswordSealService);
    const at = (offset: number) => seal(t.app, { password: PASSWORD }, Date.now() + offset) as { password: string };
    expect(service.openFields(at(-3 * 60_000))).toBe(false);
    expect(service.openFields(at(3 * 60_000))).toBe(false);
    const body = at(0);
    expect(service.openFields({ password: `${body.password.slice(0, -4)}AAAA` })).toBe(false);
    expect(service.openFields({ newPassword: body.password })).toBe(false);
    expect(service.openFields(body)).toEqual({ password: PASSWORD });
  });

  it('refuses a new password found in a breach', async () => {
    const strict = await startApp(mongo, { PASSWORD_BREACH_CHECK: 'on' });
    const breached = 'password1234';
    const suffix = createHash('sha1').update(breached).digest('hex').toUpperCase().slice(5);
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(`${suffix}:42`, { headers: { 'content-type': 'text/plain' } })));
    const res = await strict.browser().post('/api/auth/sign-up/email', { name: 'A', email: 'breach@example.com', password: breached }).expect(400);
    expect(res.body).toMatchObject({ code: 'PASSWORD_COMPROMISED' });
    await strict.browser().post('/api/auth/sign-up/email', { name: 'A', email: 'fine@example.com', password: PASSWORD }).expect(200);
    await strict.close();
  });
});
