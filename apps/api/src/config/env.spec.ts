import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
const valid = { PASSWORD_PRIVATE_KEY: privateKey, WEB_ORIGIN: 'http://localhost:3000', MONGODB_URI: 'mongodb://x/y', BETTER_AUTH_SECRET: 'x'.repeat(32) };

describe('loadEnv', () => {
  it('parses a valid environment and applies defaults', () => {
    const env = loadEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.MAIL_PROVIDER).toBe('console');
  });

  it('names the invalid variables without leaking their values', () => {
    expect(() => loadEnv({ ...valid, WEB_ORIGIN: 'not-a-url', MONGODB_URI: 'secret-value' })).toThrow('WEB_ORIGIN');
    try {
      loadEnv({ ...valid, WEB_ORIGIN: 'not-a-url' });
    } catch (error) {
      expect(String(error)).not.toContain('not-a-url');
    }
  });

  it('refuses a short auth secret', () => {
    expect(() => loadEnv({ ...valid, BETTER_AUTH_SECRET: 'short' })).toThrow('BETTER_AUTH_SECRET');
  });

  it('needs both Google values or neither', () => {
    expect(() => loadEnv({ ...valid, GOOGLE_CLIENT_ID: 'id' })).toThrow('GOOGLE_CLIENT_SECRET');
    expect(loadEnv({ ...valid, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' }).GOOGLE_CLIENT_ID).toBe('id');
  });

  it('does not allow printing links to the terminal in production', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrow('MAIL_PROVIDER');
  });

  it('makes production say how many proxies to trust', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrow('TRUSTED_PROXY_HOPS');
  });
});
