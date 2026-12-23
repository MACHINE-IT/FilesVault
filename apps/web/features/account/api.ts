/**
 * Account data access (profile, password, sessions, export, delete). Mock for now: the real calls
 * go to Better Auth and /api/v1/me. Mock rule: any non-empty password is accepted, except "wrong".
 */
import { z } from 'zod';
import { ApiError, latency, usedBytes } from '@/features/vault/api';
import { db, logActivity } from '@/features/vault/mock-db';
import type { Profile, SessionInfo } from '@/features/vault/types';

export const MIN_PASSWORD_LENGTH = 12;

export const profileSchema = z.object({ name: z.string().trim().min(1, 'Enter your name.').max(80, 'Use 80 characters or fewer.') });

export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, 'Enter your current password.'),
    next: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`).max(128, 'Use 128 characters or fewer.'),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ['confirm'], message: 'The passwords do not match.' })
  .refine((v) => v.next !== v.current, { path: ['next'], message: 'Choose a password you have not used here.' });

function checkPassword(password: string): void {
  if (!password || password === 'wrong') throw new ApiError('WRONG_PASSWORD', 'That password is not right. Try again.');
}

/** Used by the re-authentication dialog before sensitive actions. */
export async function verifyPassword(password: string): Promise<void> {
  await latency();
  checkPassword(password);
}

export async function getProfile(): Promise<Profile> {
  await latency();
  return { ...db.profile };
}

export async function updateProfile(input: { name: string }): Promise<Profile> {
  await latency();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) throw new ApiError('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Check your name.');
  db.profile.name = parsed.data.name;
  return { ...db.profile };
}

export async function changePassword(input: { current: string; next: string }): Promise<void> {
  await latency();
  checkPassword(input.current);
  if (input.next.length < MIN_PASSWORD_LENGTH) throw new ApiError('INVALID_INPUT', `Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  // A new password ends every other session.
  db.sessions = db.sessions.filter((s) => s.current);
  logActivity('password_change');
}

export async function listSessions(): Promise<SessionInfo[]> {
  await latency();
  return db.sessions.map((s) => ({ ...s }));
}

/** Signing out a device ends that session. The current session cannot be ended here: use Sign out. */
export async function revokeSession(id: string): Promise<void> {
  await latency();
  db.sessions = db.sessions.filter((s) => s.id !== id || s.current);
}

export async function revokeOtherSessions(): Promise<void> {
  await latency();
  db.sessions = db.sessions.filter((s) => s.current);
}

/** Everything the app stores about the person, as JSON. Files themselves stay in storage. */
export async function exportData() {
  await latency();
  logActivity('export');
  return {
    exportedAt: new Date().toISOString(),
    profile: db.profile,
    folders: db.folders.filter((f) => f.deletedAt === null),
    documents: db.documents,
    activity: db.activity,
    storageUsedBytes: usedBytes(),
  };
}

export async function deleteAccount(password: string): Promise<void> {
  await latency();
  checkPassword(password);
}
