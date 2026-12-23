import type { AllowedMimeType, FolderCategory, ReminderDays } from '@lifevault/shared';

export { REMINDER_DAY_OPTIONS as REMINDER_DAYS } from '@lifevault/shared';
export type { ReminderDays };

export interface VaultFolder {
  id: string;
  name: string;
  category: FolderCategory;
  /** null for a top-level folder. */
  parentId: string | null;
  /** Order among folders with the same parent, lowest first. New folders go last. */
  position: number;
  /** Documents directly in this folder (not in subfolders). */
  documentCount: number;
  subfolderCount: number;
}

/** An earlier version of a document's file, kept when the file is replaced. */
export interface DocumentVersion {
  version: number;
  fileName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  /** When this version was replaced by a newer one. */
  replacedAt: string;
}

export interface VaultDocument {
  id: string;
  folderId: string;
  title: string;
  fileName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  /** ISO date, or null when the document does not expire. */
  expiresAt: string | null;
  createdAt: string;
  /** ISO date when moved to trash, otherwise null. */
  trashedAt: string | null;
  /** True when it went to trash because its folder was deleted. It then comes back with the folder. */
  trashedWithFolder: boolean;
  /** Folder-category metadata. Some values are sensitive: see SENSITIVE_METADATA_FIELDS. */
  metadata: Record<string, string>;
  tags: string[];
  notes: string;
  /** Days before expiry to remind. null means "use the account default". */
  reminderDays: ReminderDays | null;
  /** Malware scanning arrives in Phase 2, so every file is "unscanned" until then. */
  scanStatus: 'unscanned';
  /** Current version number, starting at 1. */
  version: number;
  /** Earlier versions, newest first. */
  versions: DocumentVersion[];
}

/** A trashed document, with where it came from. */
export interface TrashItem extends VaultDocument {
  folderName: string;
  /** True when the folder is in trash too: restoring the document brings the folder back. */
  folderDeleted: boolean;
}

/** A deleted folder. Restoring it brings back everything that was deleted with it. */
export interface TrashFolder {
  id: string;
  name: string;
  category: FolderCategory;
  /** Name of the folder it was in, or null for a top-level folder. */
  parentName: string | null;
  trashedAt: string;
  /** Subfolders that come back with it. */
  subfolderCount: number;
  /** Documents that come back with it. */
  documents: TrashItem[];
  /** Every document deleted for good with it. Can be more: some may have been in trash already. */
  purgeCount: number;
}

export interface Trash {
  folders: TrashFolder[];
  /** Documents that were moved to trash on their own. */
  documents: TrashItem[];
}

export const ACTIVITY_ACTIONS = [
  'login',
  'failed_login',
  'password_change',
  'upload',
  'view',
  'download',
  'edit',
  'replace',
  'move',
  'trash',
  'restore',
  'delete',
  'folder_create',
  'folder_rename',
  'folder_move',
  'folder_delete',
  'folder_restore',
  'folder_purge',
  'export',
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export interface ActivityEntry {
  id: string;
  action: ActivityAction;
  /** The document or folder the action was on. Empty for account events like a sign-in. */
  subject: string;
  at: string;
}

export interface VaultSummary {
  totalDocuments: number;
  storageUsedBytes: number;
  quotaBytes: number;
  expiringSoon: VaultDocument[];
  expired: VaultDocument[];
  recent: VaultDocument[];
  /** Top-level folders in order. Counts include documents in their subfolders. */
  byFolder: { id: string; name: string; category: FolderCategory; count: number }[];
}

export interface AppReminder {
  document: VaultDocument;
  /** Negative when already expired. */
  daysLeft: number;
}

export interface UploadInput {
  file: File;
  folderId: string;
  title: string;
  expiresAt: string | null;
  metadata: Record<string, string>;
}

export interface UpdateDocumentInput {
  title: string;
  expiresAt: string | null;
  metadata: Record<string, string>;
  tags: string[];
  notes: string;
  reminderDays: ReminderDays | null;
}

export interface Profile {
  name: string;
  email: string;
}

export interface SessionInfo {
  id: string;
  device: string;
  lastActiveAt: string;
  current: boolean;
}
