import type { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { MongoClient } from 'mongodb';
import { LOCKOUT } from '../src/modules/auth/lockout.service.js';
import { ORIGIN, PASSWORD, signedUp, startApp, totpCode, type TestApp } from './auth-app.js';
import { startMongo } from './mongo.js';

describe('Accounts and sign-in (real MongoDB)', () => {
  let mongo: MongoMemoryReplSet;
  let t: TestApp;
  let raw: MongoClient;
  let counter = 0;
  const newEmail = () => `person${String(++counter)}@example.com`;

  beforeAll(async () => {
    mongo = await startMongo();
    t = await startApp(mongo);
    raw = await MongoClient.connect(mongo.getUri('auth-test'));
  }, 180_000);

  afterAll(async () => {
    await raw.close();
    await t.close();
    await mongo.stop();
  });

  describe('sign-up and email verification', () => {
    it('sends a link, gives no session until it is opened, then signs the person in', async () => {
      const email = newEmail();
      const b = t.browser();
      const res = await b.post('/api/auth/sign-up/email', { name: 'Asha Rao', email, password: PASSWORD, callbackURL: '/dashboard' }).expect(200);
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(t.mail.count(email)).toBe(1);
      await b.get('/api/v1/me').expect(401);

      await b.follow(t.mail.linkTo(email)).expect(302);
      const me = await b.get('/api/v1/me').expect(200);
      expect(me.body).toMatchObject({ name: 'Asha Rao', email, emailVerified: true, twoFactorEnabled: false, hasPassword: true });
    });

    it('cannot sign in before the email is confirmed, and says so only after a correct password', async () => {
      const email = newEmail();
      const b = t.browser();
      await b.post('/api/auth/sign-up/email', { name: 'Asha', email, password: PASSWORD });
      const wrong = await t.browser().post('/api/auth/sign-in/email', { email, password: 'not the password!!' }).expect(401);
      const right = await t.browser().post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(403);
      expect(right.headers['set-cookie']).toBeUndefined();
      expect(wrong.body.code).toBe('INVALID_EMAIL_OR_PASSWORD');
      expect(t.mail.count(email)).toBe(2); // sign-in resends the link
      // The sign-in screen sends no landing page, so the link must still open the app and not answer with JSON.
      expect(new URL(t.mail.linkTo(email)).searchParams.get('callbackURL')).toBe('/email-verified');
    });

    it('gives the same answer for an address that already has an account, and warns its owner', async () => {
      const email = newEmail();
      await signedUp(t, email);
      const again = await t.browser().post('/api/auth/sign-up/email', { name: 'Someone Else', email, password: PASSWORD + '!' });
      const fresh = await t.browser().post('/api/auth/sign-up/email', { name: 'New Person', email: newEmail(), password: PASSWORD });
      expect(again.status).toBe(fresh.status);
      expect(Object.keys(again.body as object).sort()).toEqual(Object.keys(fresh.body as object).sort());
      expect(t.mail.sent.at(-2)?.to).toBe(email);
      expect(t.mail.sent.at(-2)?.subject).toContain('Someone tried');
      // the original password still works: the second sign-up changed nothing
      await t.browser().post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(200);
    });

    it('rejects short passwords and bad addresses', async () => {
      await t.browser().post('/api/auth/sign-up/email', { name: 'A', email: newEmail(), password: 'short' }).expect(400);
      await t.browser().post('/api/auth/sign-up/email', { name: 'A', email: 'nope', password: PASSWORD }).expect(400);
    });

    it('stores passwords as Argon2id hashes', async () => {
      const email = newEmail();
      await signedUp(t, email);
      const user = await raw.db().collection('user').findOne({ email });
      const account = await raw.db().collection('account').findOne({ userId: user?._id, providerId: 'credential' });
      expect(String(account?.password)).toMatch(/^\$argon2id\$/);
    });

    it('starts every account with the seven category folders', async () => {
      const b = await signedUp(t, newEmail());
      const list = await b.get('/api/v1/folders').expect(200);
      expect((list.body as { name: string }[]).map((f) => f.name)).toEqual(['Medical', 'Vehicle', 'Property', 'Education', 'Finance', 'Insurance', 'Personal']);
    });
  });

  describe('every route is protected by default', () => {
    it('answers 401 without a session, except the public ones', async () => {
      const b = t.browser();
      await b.get('/api/v1/me').expect(401);
      await b.get('/api/v1/me/sessions').expect(401);
      await b.get('/api/v1/folders').expect(401);
      await b.post('/api/v1/folders', { name: 'x', parentId: null }).expect(401);
      await b.get('/api/v1/public-config').expect(200, { googleSignIn: false });
    });

    it('refuses changes from another origin and non-JSON bodies', async () => {
      const b = await signedUp(t, newEmail());
      await b.agent.post('/api/v1/folders').set('Origin', 'https://evil.example').send({ name: 'x', parentId: null }).expect(403);
      await b.agent.post('/api/v1/folders').set('Origin', ORIGIN).set('Sec-Fetch-Site', 'cross-site').send({ name: 'x', parentId: null }).expect(403);
      await b.agent.post('/api/v1/folders').set('Origin', ORIGIN).type('form').send('name=x').expect(415);
      await b.post('/api/v1/folders', { name: 'Fine', parentId: null }).expect(201);
    });

    it('validates input: trims names, applies defaults, rejects unknown fields and bad ids', async () => {
      const b = await signedUp(t, newEmail());
      const made = await b.post('/api/v1/folders', { name: '  Gadgets  ', parentId: null }).expect(201);
      expect(made.body).toMatchObject({ name: 'Gadgets', category: 'custom' });
      const bad = await b.post('/api/v1/folders', { name: 'x', parentId: null, ownerId: 'someone-else' }).expect(400);
      expect(bad.body.details).toBeInstanceOf(Array);
      await b.post('/api/v1/folders', { name: '', parentId: null }).expect(400);
      await b.post('/api/v1/folders', { name: 'Z', parentId: { $ne: null } }).expect(400);
      await b.patch('/api/v1/folders/not-an-id', { name: 'Z' }).expect(400);
    });

    it('does not let one person touch another person\'s folders', async () => {
      const a = await signedUp(t, newEmail());
      const other = await signedUp(t, newEmail());
      const created = await a.post('/api/v1/folders', { name: 'Private', parentId: null, category: 'custom' }).expect(201);
      const id = (created.body as { id: string }).id;
      await other.patch(`/api/v1/folders/${id}`, { name: 'Mine now' }).expect(404);
      await other.del(`/api/v1/folders/${id}`).expect(404);
      await other.post(`/api/v1/folders/${id}/move`, { parentId: null }).expect(404);
      const theirs = await other.get('/api/v1/folders').expect(200);
      expect((theirs.body as { id: string }[]).some((f) => f.id === id)).toBe(false);
    });
  });

  describe('sign-in lockout', () => {
    it('locks an address after repeated wrong passwords, even for the right password, and says the same for unknown addresses', async () => {
      const email = newEmail();
      await signedUp(t, email);
      const unknown = newEmail();
      for (let i = 0; i < LOCKOUT.maxFailures; i += 1) {
        await t.browser().post('/api/auth/sign-in/email', { email, password: 'wrong password here' }).expect(401);
        await t.browser().post('/api/auth/sign-in/email', { email: unknown, password: 'wrong password here' }).expect(401);
      }
      const locked = await t.browser().post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(429);
      const lockedUnknown = await t.browser().post('/api/auth/sign-in/email', { email: unknown, password: PASSWORD }).expect(429);
      expect(locked.body.code).toBe('ACCOUNT_LOCKED');
      expect(locked.body.message).toBe(lockedUnknown.body.message);
    });

    it('forgets earlier failures after a good sign-in', async () => {
      const email = newEmail();
      await signedUp(t, email);
      for (let i = 0; i < LOCKOUT.maxFailures - 1; i += 1) await t.browser().post('/api/auth/sign-in/email', { email, password: 'wrong password here' }).expect(401);
      await t.browser().post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(200);
      for (let i = 0; i < LOCKOUT.maxFailures - 1; i += 1) await t.browser().post('/api/auth/sign-in/email', { email, password: 'wrong password here' }).expect(401);
      await t.browser().post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(200);
    });
  });

  describe('forgot and reset password', () => {
    it('resets with the emailed link, ends every session, and tells the owner', async () => {
      const email = newEmail();
      const first = await signedUp(t, email);
      await t.browser().post('/api/auth/request-password-reset', { email, redirectTo: '/reset-password' }).expect(200);
      const link = t.mail.linkTo(email);
      const landing = await t.browser().follow(link).expect(302);
      const token = new URL(landing.headers.location, ORIGIN).searchParams.get('token');
      expect(token).toBeTruthy();

      const newPassword = 'a brand new passphrase 42';
      await t.browser().post('/api/auth/reset-password', { token, newPassword }).expect(200);
      expect(t.mail.sent.at(-1)?.subject).toContain('password was changed');
      await first.get('/api/v1/me').expect(401); // the old session is gone
      await t.browser().post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(401);
      await t.browser().post('/api/auth/sign-in/email', { email, password: newPassword }).expect(200);
      await t.browser().post('/api/auth/reset-password', { token, newPassword: 'another passphrase 43' }).expect(400); // link works once
    });

    it('answers the same for an unknown address and sends nothing', async () => {
      const before = t.mail.sent.length;
      const unknown = await t.browser().post('/api/auth/request-password-reset', { email: newEmail(), redirectTo: '/reset-password' });
      const email = newEmail();
      await signedUp(t, email);
      const known = await t.browser().post('/api/auth/request-password-reset', { email, redirectTo: '/reset-password' });
      expect(unknown.status).toBe(known.status);
      expect(unknown.body).toEqual(known.body);
      expect(t.mail.sent.length - before).toBe(2); // the verification email of the second person, plus its reset
    });
  });

  describe('devices and password check', () => {
    it('lists devices without tokens, ends other devices, and refuses to end the current one here', async () => {
      const email = newEmail();
      const laptop = await signedUp(t, email);
      const phone = t.browser();
      await phone.post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(200);

      const list = await laptop.get('/api/v1/me/sessions').expect(200);
      const sessions = list.body as { id: string; current: boolean; device: string }[];
      expect(sessions).toHaveLength(2);
      expect(sessions.filter((s) => s.current)).toHaveLength(1);
      expect(JSON.stringify(list.body)).not.toContain('token');

      const current = sessions.find((s) => s.current);
      await laptop.post('/api/v1/me/verify-password', { password: PASSWORD }).expect(204);
      await laptop.del(`/api/v1/me/sessions/${current?.id ?? ''}`).expect(400);
      const other = sessions.find((s) => !s.current);
      await laptop.del(`/api/v1/me/sessions/${other?.id ?? ''}`).expect(204);
      await phone.get('/api/v1/me').expect(401);
      await laptop.get('/api/v1/me').expect(200);
    });

    it('cannot end a device that belongs to someone else', async () => {
      const a = await signedUp(t, newEmail());
      const b = await signedUp(t, newEmail());
      const [theirs] = (await b.get('/api/v1/me/sessions')).body as { id: string }[];
      await a.post('/api/v1/me/verify-password', { password: PASSWORD }).expect(204);
      await a.del(`/api/v1/me/sessions/${theirs.id}`).expect(404);
      await b.get('/api/v1/me').expect(200);
    });

    it('ends all other devices at once', async () => {
      const email = newEmail();
      const laptop = await signedUp(t, email);
      const phone = t.browser();
      await phone.post('/api/auth/sign-in/email', { email, password: PASSWORD });
      await laptop.post('/api/v1/me/verify-password', { password: PASSWORD }).expect(204);
      await laptop.del('/api/v1/me/sessions').expect(204);
      await phone.get('/api/v1/me').expect(401);
      await laptop.get('/api/v1/me').expect(200);
    });

    it('guards permanent delete with a recent password check', async () => {
      const b = await signedUp(t, newEmail());
      const created = await b.post('/api/v1/folders', { name: 'Old stuff', parentId: null, category: 'custom' }).expect(201);
      const id = (created.body as { id: string }).id;
      await b.del(`/api/v1/folders/${id}`).expect(204);
      const trash = await b.get('/api/v1/folders/trash').expect(200);
      expect((trash.body as { id: string }[]).map((f) => f.id)).toContain(id);

      const blocked = await b.del(`/api/v1/folders/${id}/permanent`).expect(403);
      expect(blocked.body.code).toBe('REAUTH_REQUIRED');
      const wrong = await b.post('/api/v1/me/verify-password', { password: 'not it, sorry!!' }).expect(400);
      expect(wrong.body.code).toBe('WRONG_PASSWORD');
      await b.del(`/api/v1/folders/${id}/permanent`).expect(403); // a wrong guess unlocks nothing
      await b.post('/api/v1/me/verify-password', { password: PASSWORD }).expect(204);
      await b.del(`/api/v1/folders/${id}/permanent`).expect(204);
      expect(await raw.db().collection('auditLogs').countDocuments({ action: 'folder_delete', targetId: id })).toBe(1);
    });

    it('updates the name, and rejects unknown fields', async () => {
      const b = await signedUp(t, newEmail());
      const res = await b.patch('/api/v1/me', { name: '  Meera Iyer ' }).expect(200);
      expect(res.body.name).toBe('Meera Iyer');
      await b.patch('/api/v1/me', { name: 'A', email: 'x@example.com' }).expect(400);
      await b.patch('/api/v1/me', { name: '' }).expect(400);
    });

    it('exports the profile and folders', async () => {
      const b = await signedUp(t, newEmail());
      await b.post('/api/v1/me/verify-password', { password: PASSWORD }).expect(204);
      const res = await b.get('/api/v1/me/export').expect(200);
      expect(res.body.profile.email).toBeTruthy();
      expect(res.body.folders).toHaveLength(7);
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|token|secret|argon2/i);
    });
  });

  describe('two-factor authentication', () => {
    it('is set up with a password and a code, asked for at sign-in, and has recovery codes', async () => {
      const email = newEmail();
      const b = await signedUp(t, email);

      await b.post('/api/auth/two-factor/enable', { password: 'wrong password here' }).expect(400);
      const enabled = await b.post('/api/auth/two-factor/enable', { password: PASSWORD }).expect(200);
      const { totpURI, backupCodes } = enabled.body as { totpURI: string; backupCodes: string[] };
      expect(backupCodes).toHaveLength(10);
      expect((await b.get('/api/v1/me')).body.twoFactorEnabled).toBe(false); // not on until a code proves the app works

      await b.post('/api/auth/two-factor/verify-totp', { code: '000000' }).expect(401);
      await b.post('/api/auth/two-factor/verify-totp', { code: totpCode(totpURI) }).expect(200);
      expect((await b.get('/api/v1/me')).body.twoFactorEnabled).toBe(true);

      // a new sign-in now stops after the password
      const next = t.browser();
      const step1 = await next.post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(200);
      expect(step1.body.twoFactorRedirect).toBe(true);
      await next.get('/api/v1/me').expect(401);
      await next.post('/api/auth/two-factor/verify-totp', { code: '123456' }).expect(401);
      await next.post('/api/auth/two-factor/verify-totp', { code: totpCode(totpURI) }).expect(200);
      await next.get('/api/v1/me').expect(200);

      // a recovery code works once
      const rescue = t.browser();
      await rescue.post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(200);
      await rescue.post('/api/auth/two-factor/verify-backup-code', { code: backupCodes[0] }).expect(200);
      await rescue.get('/api/v1/me').expect(200);
      const reuse = t.browser();
      await reuse.post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(200);
      await reuse.post('/api/auth/two-factor/verify-backup-code', { code: backupCodes[0] }).expect(401);
    });

    it('can be switched off with the password', async () => {
      const email = newEmail();
      const b = await signedUp(t, email);
      const { totpURI } = (await b.post('/api/auth/two-factor/enable', { password: PASSWORD })).body as { totpURI: string };
      await b.post('/api/auth/two-factor/verify-totp', { code: totpCode(totpURI) }).expect(200);
      await b.post('/api/auth/two-factor/disable', { password: 'wrong password here' }).expect(400);
      await b.post('/api/auth/two-factor/disable', { password: PASSWORD }).expect(200);
      const next = t.browser();
      const res = await next.post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(200);
      expect(res.body.twoFactorRedirect).toBeFalsy();
    });

    it('keeps the authenticator secret encrypted in the database', async () => {
      const email = newEmail();
      const b = await signedUp(t, email);
      const { totpURI } = (await b.post('/api/auth/two-factor/enable', { password: PASSWORD })).body as { totpURI: string };
      const secret = new URL(totpURI).searchParams.get('secret') ?? '';
      const stored = JSON.stringify(await raw.db().collection('twoFactor').find().toArray());
      expect(secret.length).toBeGreaterThan(10);
      expect(stored).not.toContain(secret);
    });
  });

  describe('delete account', () => {
    it('needs the password, then removes the person, their sessions and their folders', async () => {
      const email = newEmail();
      const b = await signedUp(t, email);
      const me = (await b.get('/api/v1/me')).body as { id: string };
      await b.post('/api/auth/delete-user', { password: 'wrong password here' }).expect(400);
      await b.post('/api/auth/delete-user', { password: PASSWORD }).expect(200);

      await b.get('/api/v1/me').expect(401);
      await t.browser().post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(401);
      const { ObjectId } = await import('mongodb');
      const owner = new ObjectId(me.id);
      expect(await raw.db().collection('folders').countDocuments({ ownerId: owner })).toBe(0);
      expect(await raw.db().collection('folderTrees').countDocuments({ ownerId: owner })).toBe(0);
      expect(await raw.db().collection('user').countDocuments({ email })).toBe(0);
      expect(await raw.db().collection('session').countDocuments({ userId: owner })).toBe(0);
    });
  });

  describe('security rules found in review', () => {
    const logged = async (email: string) => {
      const user = await raw.db().collection('user').findOne({ email });
      const rows = await raw.db().collection('auditLogs').find({ userId: user?._id }).sort({ createdAt: 1 }).toArray();
      return rows.map((row) => row.action as string);
    };

    it('never deletes an account without the password, even right after sign-in', async () => {
      const email = newEmail();
      const b = await signedUp(t, email);
      const res = await b.post('/api/auth/delete-user', {}).expect(400);
      expect(res.body.code).toBe('PASSWORD_REQUIRED');
      await b.post('/api/auth/delete-user', { password: '' }).expect(400);
      await b.get('/api/v1/me').expect(200);
    });

    it('lets a Google-only person delete the account only right after signing in', async () => {
      const email = newEmail();
      const b = await signedUp(t, email);
      const user = await raw.db().collection('user').findOne({ email });
      await raw.db().collection('account').deleteMany({ userId: user?._id }); // no password, as with Google
      const sessions = raw.db().collection('session');
      await sessions.updateMany({ userId: user?._id }, { $set: { createdAt: new Date(Date.now() - 6 * 60_000) } });
      const late = await b.post('/api/auth/delete-user', {}).expect(400);
      expect(late.body.code).toBe('REAUTH_REQUIRED');
      await sessions.updateMany({ userId: user?._id }, { $set: { createdAt: new Date() } });
      await b.post('/api/auth/delete-user', {}).expect(200);
    });

    it('removes the two-factor secret with the account', async () => {
      const email = newEmail();
      const b = await signedUp(t, email);
      await b.post('/api/auth/two-factor/enable', { password: PASSWORD }).expect(200);
      const user = await raw.db().collection('user').findOne({ email });
      expect(await raw.db().collection('twoFactor').countDocuments({ userId: user?._id })).toBe(1);
      await b.post('/api/auth/delete-user', { password: PASSWORD }).expect(200);
      expect(await raw.db().collection('twoFactor').countDocuments({ userId: user?._id })).toBe(0);
      expect(await raw.db().collection('auditLogs').countDocuments({ userId: user?._id, action: 'account_delete' })).toBe(1);
    });

    it('asks for the password again before export and before signing out other devices', async () => {
      const b = await signedUp(t, newEmail());
      for (const res of [await b.get('/api/v1/me/export'), await b.del('/api/v1/me/sessions'), await b.del('/api/v1/me/sessions/0123456789abcdef01234567')]) {
        expect(res.status).toBe(403);
        expect(res.body.code).toBe('REAUTH_REQUIRED');
      }
    });

    it('closes the library routes that would skip those checks', async () => {
      const b = await signedUp(t, newEmail());
      await b.post('/api/auth/verify-password', { password: PASSWORD }).expect(404);
      await b.get('/api/auth/list-sessions').expect(404);
      await b.post('/api/auth/revoke-other-sessions', {}).expect(404);
      await b.post('/api/auth/update-user', { name: 'x'.repeat(500) }).expect(404);
    });

    it('limits the size of sign-in requests and checks the name', async () => {
      const big = { name: 'N'.repeat(200_000), email: newEmail(), password: PASSWORD };
      await t.browser().post('/api/auth/sign-up/email', big).expect(413);
      const long = await t.browser().post('/api/auth/sign-up/email', { ...big, name: 'N'.repeat(81) }).expect(400);
      expect(long.body.code).toBe('INVALID_NAME');
      await t.browser().post('/api/auth/sign-up/email', { ...big, name: 'bad\u202Ename' }).expect(400);
      const email = newEmail();
      await t.browser().post('/api/auth/sign-up/email', { name: '  क्\u200Dष  ', email, password: PASSWORD }).expect(200);
      expect((await raw.db().collection('user').findOne({ email }))?.name).toBe('क्\u200Dष');
    });

    it('ignores a client address that the client made up', async () => {
      const direct = await startApp(mongo, { TRUSTED_PROXY_HOPS: '0' });
      const email = newEmail();
      await signedUp(t, email);
      await direct
        .browser()
        .post('/api/auth/sign-in/email', { email, password: PASSWORD })
        .set('X-Forwarded-For', '203.0.113.7')
        .set('X-FilesVault-Client-IP', '203.0.113.8')
        .expect(200);
      const user = await raw.db().collection('user').findOne({ email });
      const addresses = (await raw.db().collection('session').find({ userId: user?._id }).toArray()).map((s) => String(s.ipAddress));
      expect(addresses.join()).not.toContain('203.0.113');
      await direct.close();
    });

    it('records sign-ins, wrong passwords and password changes', async () => {
      const email = newEmail();
      const b = await signedUp(t, email);
      await t.browser().post('/api/auth/sign-in/email', { email, password: 'wrong password here' }).expect(401);
      await b.post('/api/auth/change-password', { currentPassword: PASSWORD, newPassword: 'a brand new passphrase 42', revokeOtherSessions: true }).expect(200);
      // the first "login" is the email verification link, which signs the person in
      expect(await logged(email)).toEqual(['login', 'failed_login', 'password_change']);
    });

    it('counts a two-factor sign-in once, after the code', async () => {
      const email = newEmail();
      const b = await signedUp(t, email);
      const { totpURI } = (await b.post('/api/auth/two-factor/enable', { password: PASSWORD })).body as { totpURI: string };
      await b.post('/api/auth/two-factor/verify-totp', { code: totpCode(totpURI) }).expect(200);
      const next = t.browser();
      await next.post('/api/auth/sign-in/email', { email, password: PASSWORD }).expect(200);
      expect(await logged(email)).toEqual(['login']);
      await next.post('/api/auth/two-factor/verify-totp', { code: totpCode(totpURI) }).expect(200);
      expect(await logged(email)).toEqual(['login', 'login']);
    });
  });
});
