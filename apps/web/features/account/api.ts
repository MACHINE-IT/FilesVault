/**
 * Account data access: profile, password, devices, two-factor, export and delete. Real calls:
 * `/api/v1/me/*` for what the API owns, Better Auth (`authClient`) for password, 2FA and account deletion.
 */
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, newPasswordSchema, personNameSchema, type MeDto, type SessionDto } from '@filesvault/shared';
import { z } from 'zod';
import { ApiError } from '@/features/vault/api';
import { api } from '@/lib/api-client';
import { authClient } from '@/lib/auth-client';

export { MIN_PASSWORD_LENGTH };

export type Profile = MeDto;
export type SessionInfo = SessionDto;

export const profileSchema = z.object({ name: personNameSchema });

export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, 'Enter your current password.'),
    next: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ['confirm'], message: 'The passwords do not match.' })
  .refine((v) => v.next !== v.current, { path: ['next'], message: 'Choose a password you have not used here.' });

/** What Better Auth says went wrong, in words for the person. */
export function authFailure(error: { code?: string; message?: string; status?: number } | null | undefined, fallback: string): ApiError {
  switch (error?.code) {
    case 'INVALID_PASSWORD':
    case 'INVALID_EMAIL_OR_PASSWORD':
      return new ApiError('WRONG_PASSWORD', 'That password is not right. Try again.');
    case 'PASSWORD_COMPROMISED':
    case 'PASSWORD_NOT_SEALED':
    case 'PASSWORD_REQUIRED':
      return new ApiError('INVALID_INPUT', error.message ?? fallback);
    case 'REAUTH_REQUIRED':
      return new ApiError('REAUTH_REQUIRED', error.message ?? fallback);
    case 'ACCOUNT_LOCKED':
      return new ApiError('ACCOUNT_LOCKED', error.message ?? 'Too many attempts. Try again later.');
    default:
      if (error?.status === 429) return new ApiError('RATE_LIMITED', 'Too many attempts. Wait a few minutes and try again.');
      return new ApiError('INVALID_INPUT', fallback);
  }
}

/** Used by the "confirm it is you" dialog. The API remembers it for five minutes and enforces it on sensitive routes. */
export function verifyPassword(password: string): Promise<void> {
  return api<void>('/me/verify-password', { method: 'POST', body: { password: password.slice(0, MAX_PASSWORD_LENGTH) } });
}

export const getProfile = () => api<Profile>('/me');

export function updateProfile(input: { name: string }): Promise<Profile> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return Promise.reject(new ApiError('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Check your name.'));
  return api<Profile>('/me', { method: 'PATCH', body: parsed.data });
}

/** Ends every other session too: a changed password should lock out whoever else had it. */
export async function changePassword(input: { current: string; next: string }): Promise<void> {
  const { error } = await authClient.changePassword({ currentPassword: input.current, newPassword: input.next, revokeOtherSessions: true });
  if (error) throw authFailure(error, 'Could not change your password. Try again in a moment.');
}

export const listSessions = () => api<SessionInfo[]>('/me/sessions');
export const revokeSession = (id: string) => api<void>(`/me/sessions/${id}`, { method: 'DELETE' });
export const revokeOtherSessions = () => api<void>('/me/sessions', { method: 'DELETE' });

/** Everything stored about the person, as JSON. Documents join it when they are saved on the server. */
export const exportData = () => api<Record<string, unknown>>('/me/export');

export async function deleteAccount(password?: string): Promise<void> {
  const { error } = await authClient.deleteUser(password ? { password } : {});
  if (error) throw authFailure(error, 'Could not delete your account. Try again in a moment.');
}

// ---------- Two-factor authentication ----------

export interface TwoFactorSetup {
  /** `otpauth://` link: the QR code and the "open in app" link. Treat it as a secret. */
  uri: string;
  /** The same secret as typed text, for people who cannot scan. */
  key: string;
  recoveryCodes: string[];
}

export async function startTwoFactor(password: string): Promise<TwoFactorSetup> {
  const { data, error } = await authClient.twoFactor.enable({ password });
  if (error || !data) throw authFailure(error, 'Could not start setup. Try again in a moment.');
  // The server can also offer e-mailed codes. We only use the authenticator-app kind.
  if (data.method !== 'totp') throw new ApiError('SERVER', 'Could not start setup. Try again in a moment.');
  const key = new URL(data.totpURI).searchParams.get('secret') ?? '';
  return { uri: data.totpURI, key, recoveryCodes: data.backupCodes };
}

export async function confirmTwoFactor(code: string): Promise<void> {
  const { error } = await authClient.twoFactor.verifyTotp({ code });
  if (error) throw new ApiError('INVALID_INPUT', 'That code did not work. Check the app and try the new code.');
}

export async function disableTwoFactor(password: string): Promise<void> {
  const { error } = await authClient.twoFactor.disable({ password });
  if (error) throw authFailure(error, 'Could not turn off 2FA. Try again in a moment.');
}

export async function newRecoveryCodes(password: string): Promise<string[]> {
  const { data, error } = await authClient.twoFactor.generateBackupCodes({ password });
  if (error || !data) throw authFailure(error, 'Could not make new codes. Try again in a moment.');
  return data.backupCodes;
}
