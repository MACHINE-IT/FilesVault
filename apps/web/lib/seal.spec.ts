import { constants, createDecipheriv, generateKeyPairSync, privateDecrypt } from 'node:crypto';
import { PASSWORD_KEY_META, SERVER_TIME_META } from '@filesvault/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicKey = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

/** Opens a sealed value the way the API does. */
function open(sealed: string, field: string): { v: string; t: number; n: string } {
  const [, wrapped = '', iv = '', data = ''] = sealed.split('.');
  const key = privateDecrypt({ key: pair.privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(wrapped, 'base64url'));
  const bytes = Buffer.from(data, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(field));
  decipher.setAuthTag(bytes.subarray(-16));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(0, -16)), decipher.final()]).toString()) as { v: string; t: number; n: string };
}

/** A page as app/layout.tsx renders it, and a fresh copy of the module that reads it. */
async function onPage(meta: Record<string, string>) {
  vi.stubGlobal('document', {
    querySelector: (selector: string) => {
      const name = /name="([^"]+)"/.exec(selector)?.[1] ?? '';
      return name in meta ? { content: meta[name] } : null;
    },
  });
  const spy = vi.fn(() => Promise.resolve(new Response('{}')));
  vi.stubGlobal('fetch', spy);
  vi.resetModules();
  return { ...(await import('./seal')), fetch: spy };
}

afterEach(() => vi.unstubAllGlobals());

describe('sealing passwords', () => {
  it('encrypts every password field and leaves the rest alone', async () => {
    const { sealPasswords, fetch } = await onPage({ [PASSWORD_KEY_META]: publicKey });
    const sealed = await sealPasswords({ email: 'a@example.com', currentPassword: 'old secret ✓', newPassword: 'new secret' });
    expect(sealed.email).toBe('a@example.com');
    expect(JSON.stringify(sealed)).not.toContain('secret');
    const current = open(String(sealed.currentPassword), 'currentPassword');
    expect(current.v).toBe('old secret ✓');
    expect(open(String(sealed.newPassword), 'newPassword')).toMatchObject({ v: 'new secret', t: current.t, n: current.n });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('stamps the server’s time, even when this device’s clock is wrong', async () => {
    const anHourAhead = Math.round(performance.timeOrigin) + 3_600_000;
    const { sealPasswords } = await onPage({ [PASSWORD_KEY_META]: publicKey, [SERVER_TIME_META]: String(anHourAhead) });
    const sealed = await sealPasswords({ password: 'x' });
    expect(Math.abs(open(String(sealed.password), 'password').t - (Date.now() + 3_600_000))).toBeLessThan(5_000);
  });

  it('sends nothing when the page has no key', async () => {
    const { sealingFetch, fetch } = await onPage({});
    await expect(sealingFetch('/api/x', { method: 'POST', body: JSON.stringify({ password: 'secret' }) })).rejects.toThrow('securely');
    expect(fetch).not.toHaveBeenCalled();
  });
});
