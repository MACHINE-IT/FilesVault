import { createPrivateKey } from 'node:crypto';
import { z } from 'zod';

function isRsaPrivateKey(value: string): boolean {
  try {
    const key = createPrivateKey({ key: Buffer.from(value, 'base64'), format: 'der', type: 'pkcs8' });
    return key.asymmetricKeyType === 'rsa' && (key.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048;
  } catch {
    return false;
  }
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    /** Proxies between the internet and the API whose X-Forwarded-For entry is believed. Required in production. */
    TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(5).optional(),
    /** Public origin of the web app. The browser only ever talks to this origin (Next proxies /api). */
    WEB_ORIGIN: z.url(),
    MONGODB_URI: z.string().min(1),
    /** Signs cookies and encrypts 2FA secrets. At least 32 random characters: `openssl rand -base64 48`. */
    BETTER_AUTH_SECRET: z.string().min(32),
    /** Opens the passwords the browser encrypts. Make the pair with `node scripts/generate-password-key.mjs`. */
    PASSWORD_PRIVATE_KEY: z.string().refine(isRsaPrivateKey, 'Not an RSA private key'),
    /** Google sign-in is switched on only when both are set. */
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    /** `console` prints the links in the API terminal. Resend arrives at the end of the project. */
    MAIL_PROVIDER: z.enum(['console']).default('console'),
    /** Rejects passwords found in known breaches (Have I Been Pwned). Turn off only when working offline. */
    PASSWORD_BREACH_CHECK: z.enum(['on', 'off']).default('on'),
  })
  .refine((e) => (e.GOOGLE_CLIENT_ID === undefined) === (e.GOOGLE_CLIENT_SECRET === undefined), {
    path: ['GOOGLE_CLIENT_SECRET'],
    error: 'Set both Google values or neither',
  })
  .refine((e) => e.NODE_ENV !== 'production' || e.TRUSTED_PROXY_HOPS !== undefined, {
    path: ['TRUSTED_PROXY_HOPS'],
    error: 'Say how many proxies are in front of the API',
  })
  // `console` is the only provider so far. When Resend is added, production may use it and nothing else.
  .refine((e) => e.NODE_ENV !== 'production', {
    path: ['MAIL_PROVIDER'],
    error: 'Production needs a real mail provider',
  });

export type Env = z.infer<typeof envSchema>;

/** Validate process.env once at startup. Fails fast with the names of bad variables only (no values). */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((i) => i.path.join('.')))];
    throw new Error(`Invalid environment configuration: ${names.join(', ')}`);
  }
  return result.data;
}
