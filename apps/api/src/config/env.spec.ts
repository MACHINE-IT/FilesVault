import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('loadEnv', () => {
  it('parses a valid environment and applies defaults', () => {
    const env = loadEnv({ WEB_ORIGIN: 'http://localhost:3000', MONGODB_URI: 'mongodb://x/y' });
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
  });

  it('names the invalid variables without leaking their values', () => {
    expect(() => loadEnv({ WEB_ORIGIN: 'not-a-url', MONGODB_URI: 'secret-value' })).toThrow(
      'WEB_ORIGIN',
    );
    try {
      loadEnv({ WEB_ORIGIN: 'not-a-url', MONGODB_URI: 'secret-value' });
    } catch (error) {
      expect(String(error)).not.toContain('not-a-url');
    }
  });
});
