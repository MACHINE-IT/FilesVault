import { ApiError } from '@/features/vault/api';
import { authFailure } from '@/features/account/api';
import { authClient } from '@/lib/auth-client';
import type { SignUpValues } from './schemas';

export type SignInResult = 'signed-in' | 'two-factor' | 'unverified';

const TRY_AGAIN = 'Something went wrong. Try again in a moment.';

/** Throws when the server failed or could not be reached, so that is never reported as success or as a wrong code. */
function assertServerAnswered(error: { status?: number } | null): void {
  if ((error?.status ?? 0) >= 500) throw new ApiError('SERVER', 'We cannot reach FilesVault right now. Please try again in a moment.');
}

/** The page the verification and reset links land on. They are relative: the link opens on the same site. */
export const VERIFIED_PATH = '/email-verified';
export const RESET_PATH = '/reset-password';

export async function signUp(values: SignUpValues): Promise<void> {
  const { error } = await authClient.signUp.email({ ...values, callbackURL: VERIFIED_PATH });
  assertServerAnswered(error);
  if (error) throw error.status === 429 ? new ApiError('RATE_LIMITED', 'Too many attempts. Wait a while and try again.') : new ApiError('INVALID_INPUT', error.message ?? TRY_AGAIN);
}

export async function signIn(values: { email: string; password: string }): Promise<SignInResult> {
  const { data, error } = await authClient.signIn.email(values);
  assertServerAnswered(error);
  if (error) {
    if (error.code === 'EMAIL_NOT_VERIFIED') return 'unverified';
    // Wrong email and wrong password get the same words, so nobody can tell which accounts exist.
    if (error.code === 'INVALID_EMAIL_OR_PASSWORD') throw new ApiError('WRONG_PASSWORD', 'That email and password do not match. Please check them and try again.');
    throw authFailure(error, TRY_AGAIN);
  }
  return 'twoFactorRedirect' in data && data.twoFactorRedirect ? 'two-factor' : 'signed-in';
}

/** Throws unless the server confirmed it: until then the session is still open, and the person must know. */
export async function signOut(): Promise<void> {
  const failed = new ApiError('SERVER', 'Could not sign out. You are still signed in. Try again in a moment.');
  const { error } = await authClient.signOut().catch(() => Promise.reject(failed));
  if (error) throw failed;
}

export async function resendVerification(email: string): Promise<void> {
  const { error } = await authClient.sendVerificationEmail({ email, callbackURL: VERIFIED_PATH });
  assertServerAnswered(error);
  if (error?.status === 429) throw new ApiError('RATE_LIMITED', 'Too many emails. Wait a few minutes and try again.');
}

/** Always succeeds from the person's point of view: the answer never says whether the address has an account. */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await authClient.requestPasswordReset({ email, redirectTo: RESET_PATH });
  assertServerAnswered(error);
  if (error?.status === 429) throw new ApiError('RATE_LIMITED', 'Too many requests. Wait a while and try again.');
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const { error } = await authClient.resetPassword({ token, newPassword: password });
  assertServerAnswered(error);
  if (!error) return;
  if (error.code === 'INVALID_TOKEN') throw new ApiError('INVALID_INPUT', 'This link has expired or was already used. Ask for a new one.');
  throw authFailure(error, TRY_AGAIN);
}

export async function signInWithGoogle(next: string): Promise<void> {
  const { error } = await authClient.signIn.social({ provider: 'google', callbackURL: next, errorCallbackURL: '/login?error=google' });
  if (error) throw new ApiError('INVALID_INPUT', 'Google sign-in is not available right now.');
}

export async function verifyLoginCode(code: string): Promise<void> {
  const { error } = await authClient.twoFactor.verifyTotp({ code });
  assertServerAnswered(error);
  if (error) throw twoFactorFailure(error);
}

export async function verifyLoginRecoveryCode(code: string): Promise<void> {
  const { error } = await authClient.twoFactor.verifyBackupCode({ code: code.replace(/\s+/g, '') });
  assertServerAnswered(error);
  if (error) throw twoFactorFailure(error);
}

function twoFactorFailure(error: { status?: number; code?: string }): ApiError {
  if (error.status === 429) return new ApiError('RATE_LIMITED', 'Too many tries. Wait a few minutes, then sign in again.');
  if (error.code === 'INVALID_TWO_FACTOR_COOKIE') return new ApiError('UNAUTHENTICATED', 'Your sign-in took too long. Start again.');
  return new ApiError('INVALID_INPUT', 'That code did not work. Check it and try again.');
}

export async function getPublicConfig(): Promise<{ googleSignIn: boolean }> {
  try {
    const response = await fetch('/api/v1/public-config');
    return response.ok ? ((await response.json()) as { googleSignIn: boolean }) : { googleSignIn: false };
  } catch {
    return { googleSignIn: false };
  }
}
