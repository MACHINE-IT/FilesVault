import { emailSchema, newPasswordSchema, personNameSchema } from '@filesvault/shared';
import { z } from 'zod';

export const signUpSchema = z.object({ name: personNameSchema, email: emailSchema, password: newPasswordSchema });
export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password.').max(128) });
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({ password: newPasswordSchema });
export const authenticatorCodeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits from your app.') });
export const recoveryCodeSchema = z.object({ code: z.string().trim().min(6, 'Enter one of your recovery codes.').max(32) });

export type SignUpValues = z.infer<typeof signUpSchema>;
export type SignInValues = z.infer<typeof signInSchema>;

/** Only same-site paths: a `next` parameter must never send someone to another website after sign-in. */
export function safeNext(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next?.startsWith('/')) return fallback;
  // Judge it the way the browser will: it drops tabs and newlines and reads "\" as "/", so "/\t/evil.com" leaves the site.
  const here = 'https://filesvault.invalid';
  const url = new URL(next, here);
  const path = url.pathname + url.search + url.hash;
  // "/.//evil.com" stays on this origin, but its path becomes "//evil.com", which leaves the site.
  return url.origin === here && !path.startsWith('//') ? path : fallback;
}
