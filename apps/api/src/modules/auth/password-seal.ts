import { constants, createDecipheriv, createPrivateKey, privateDecrypt, type KeyObject } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { PASSWORD_FIELDS, SEALED_PREFIX, SEAL_MAX_AGE_MS, MAX_SEALED_PASSWORD_LENGTH } from '@filesvault/shared';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import { APP_ENV } from './auth.tokens.js';

const TAG_BYTES = 16;

const payloadSchema = z.strictObject({ v: z.string(), t: z.number(), n: z.string().min(16).max(64) });

/**
 * Passwords arrive encrypted in the browser, on top of HTTPS, so they are not readable in the request body,
 * proxy logs or a saved network trace. This adds to HTTPS and never replaces it.
 *
 * - RSA-OAEP wraps a one-off AES-256-GCM key; the field name is authenticated, so fields cannot be swapped.
 * - Each value carries the time and a random nonce. Old values and reused nonces are refused.
 * - The public key reaches the browser with the page (PASSWORD_PUBLIC_KEY in the web app).
 * - Used nonces are kept in memory. Running more than one API instance would need a shared store.
 */
@Injectable()
export class PasswordSealService {
  private readonly privateKey: KeyObject;
  private readonly used = new Map<string, number>();

  constructor(@Inject(APP_ENV) env: Env) {
    this.privateKey = createPrivateKey({ key: Buffer.from(env.PASSWORD_PRIVATE_KEY, 'base64'), format: 'der', type: 'pkcs8' });
  }

  /**
   * Opens every password field of a request body.
   * `null`: there is no password field. `false`: one is not properly sealed, too old or already used.
   */
  openFields(body: unknown, now = Date.now()): Record<string, unknown> | null | false {
    if (typeof body !== 'object' || body === null) return null;
    const source = new Map<string, unknown>(Object.entries(body));
    const fields = PASSWORD_FIELDS.filter((field) => source.get(field) !== undefined);
    if (fields.length === 0) return null;

    const opened = new Map(source);
    const nonces = new Map<string, number>();
    for (const field of fields) {
      const payload = this.open(source.get(field), field);
      if (!payload || Math.abs(now - payload.t) > SEAL_MAX_AGE_MS || this.used.has(payload.n)) return false;
      nonces.set(payload.n, payload.t + SEAL_MAX_AGE_MS);
      opened.set(field, payload.v);
    }

    for (const [nonce, expires] of this.used) if (expires < now) this.used.delete(nonce);
    for (const [nonce, expires] of nonces) this.used.set(nonce, expires);
    return Object.fromEntries(opened);
  }

  private open(sealed: unknown, field: string): z.infer<typeof payloadSchema> | null {
    if (typeof sealed !== 'string' || sealed.length > MAX_SEALED_PASSWORD_LENGTH) return null;
    const [prefix, wrappedKey, iv, data, ...rest] = sealed.split('.');
    if (prefix !== SEALED_PREFIX || !wrappedKey || !iv || !data || rest.length > 0) return null;
    try {
      const key = privateDecrypt({ key: this.privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(wrappedKey, 'base64url'));
      const bytes = Buffer.from(data, 'base64url');
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'), { authTagLength: TAG_BYTES });
      decipher.setAAD(Buffer.from(field));
      decipher.setAuthTag(bytes.subarray(-TAG_BYTES));
      const text = Buffer.concat([decipher.update(bytes.subarray(0, -TAG_BYTES)), decipher.final()]).toString('utf8');
      return payloadSchema.parse(JSON.parse(text));
    } catch {
      // Wrong key, tampered data or bad JSON all get the same answer.
      return null;
    }
  }
}
