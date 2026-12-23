/** Upload limits shared by the API (authoritative) and the web client (for UX). */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const DEFAULT_QUOTA_BYTES = 100 * 1024 * 1024;

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const TRASH_RETENTION_DAYS = 30;
