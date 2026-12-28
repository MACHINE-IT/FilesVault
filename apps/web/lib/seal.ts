import { PASSWORD_FIELDS, PASSWORD_KEY_META, SEALED_PREFIX, SERVER_TIME_META } from '@filesvault/shared';

/**
 * Encrypts every password in a request body before it is sent, so it is not readable in the Network tab,
 * proxy logs or a saved trace. It adds to HTTPS and never replaces it. See the API's PasswordSealService.
 * The public key and the server's time arrive with the page (app/layout.tsx), so no extra request is made.
 */

const UNAVAILABLE = 'Could not send your password securely. Refresh the page and try again.';

const toBase64Url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const pageValue = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content;

let clockOffset: number | undefined;

/** The time by the server's clock, so a device with a wrong clock can still sign in. */
function serverNow(): number {
  if (clockOffset === undefined) {
    const rendered = Number(pageValue(SERVER_TIME_META));
    // Server time when the page was made, against this device's time when it asked for the page.
    clockOffset = rendered ? rendered - performance.timeOrigin : 0;
  }
  return Math.round(Date.now() + clockOffset);
}

async function seal(value: string, field: string, stamp: { t: number; n: string }, publicKey: CryptoKey): Promise<string> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(field) },
    key,
    new TextEncoder().encode(JSON.stringify({ v: value, ...stamp })),
  );
  const wrappedKey = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, publicKey, await crypto.subtle.exportKey('raw', key));
  return [SEALED_PREFIX, toBase64Url(wrappedKey), toBase64Url(iv), toBase64Url(data)].join('.');
}

export async function sealPasswords(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const fields = PASSWORD_FIELDS.filter((field) => typeof body[field] === 'string');
  if (fields.length === 0) return body;
  // Browsers offer encryption only on HTTPS and localhost. Never fall back to sending the password as it is.
  if (!globalThis.crypto?.subtle) throw new Error('Open FilesVault over HTTPS to sign in.');

  const publicKey = pageValue(PASSWORD_KEY_META);
  if (!publicKey) throw new Error(UNAVAILABLE);
  const imported = await crypto.subtle.importKey(
    'spki',
    Uint8Array.from(atob(publicKey), (c) => c.charCodeAt(0)),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt'],
  );
  const stamp = { t: serverNow(), n: toBase64Url(crypto.getRandomValues(new Uint8Array(16))) };
  const sealed = { ...body };
  for (const field of fields) sealed[field] = await seal(body[field] as string, field, stamp, imported);
  return sealed;
}

/** `fetch` for anything that may carry a password: JSON bodies are sealed on the way out. */
export async function sealingFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof init?.body !== 'string') return fetch(input, init);
  const body: unknown = JSON.parse(init.body);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return fetch(input, init);
  return fetch(input, { ...init, body: JSON.stringify(await sealPasswords(body as Record<string, unknown>)) });
}
