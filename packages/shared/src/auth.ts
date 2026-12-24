import { z } from 'zod';

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_NAME_LENGTH = 80;

/** Request fields that hold a password. The browser encrypts them and the API refuses them unencrypted. */
export const PASSWORD_FIELDS = ['password', 'currentPassword', 'newPassword'] as const;
export const SEALED_PREFIX = 'sealed1';
export const MAX_SEALED_PASSWORD_LENGTH = 4096;

/** How old a sealed password may be. */
export const SEAL_MAX_AGE_MS = 2 * 60_000;
/** `<meta>` names the web app uses to hand the page its public key and the server's time. */
export const PASSWORD_KEY_META = 'lv-password-key';
export const SERVER_TIME_META = 'lv-server-time';

/** Characters that never belong in a name: controls, invisible and bidirectional marks. */
// eslint-disable-next-line no-control-regex -- the point is to match these characters
const HIDDEN_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;

export const personNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter your name.')
  .max(MAX_NAME_LENGTH, `Use ${String(MAX_NAME_LENGTH)} characters or fewer.`)
  .refine((v) => !HIDDEN_CHARACTERS.test(v), 'Use letters, numbers and normal punctuation only.')
  .transform((v) => v.normalize('NFC'));

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'That email address is too long.')
  .pipe(z.email('Enter a valid email address.'));

export const newPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${String(MIN_PASSWORD_LENGTH)} characters.`)
  .max(MAX_PASSWORD_LENGTH, `Use ${String(MAX_PASSWORD_LENGTH)} characters or fewer.`);

/** Request bodies of /api/v1/me routes. Strict: unknown fields are rejected. */
export const updateProfileSchema = z.strictObject({ name: personNameSchema });
/** Empty is allowed on purpose: people who signed up with Google have no password and are checked by how recently they signed in. */
export const verifyPasswordSchema = z.strictObject({ password: z.string().max(MAX_SEALED_PASSWORD_LENGTH) });

/** The signed-in person, as GET /api/v1/me returns them. */
export const meDtoSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  twoFactorEnabled: z.boolean(),
  /** False for people who signed up with Google only. */
  hasPassword: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type MeDto = z.infer<typeof meDtoSchema>;

export const sessionDtoSchema = z.strictObject({
  id: z.string(),
  device: z.string(),
  lastActiveAt: z.iso.datetime(),
  current: z.boolean(),
});
export type SessionDto = z.infer<typeof sessionDtoSchema>;
