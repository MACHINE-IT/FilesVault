import type { ActivityAction } from './types';

/** Labels for the activity feed. Written so "<label> <subject>" reads as a sentence. */
export const ACTIVITY_LABEL: Record<ActivityAction, string> = {
  login: 'Signed in',
  failed_login: 'Failed sign-in attempt',
  password_change: 'Changed your password',
  upload: 'Uploaded',
  view: 'Viewed',
  download: 'Downloaded',
  edit: 'Edited',
  replace: 'Replaced the file in',
  move: 'Moved',
  trash: 'Moved to trash',
  restore: 'Restored',
  delete: 'Permanently deleted',
  folder_create: 'Created folder',
  folder_rename: 'Renamed folder',
  folder_move: 'Moved folder',
  folder_delete: 'Moved folder to trash',
  folder_restore: 'Restored folder',
  folder_purge: 'Permanently deleted folder',
  export: 'Exported your data',
};

/** Actions that deserve a second look. Shown with text, never by color alone. */
export const ACTIVITY_NEEDS_ATTENTION: ReadonlySet<ActivityAction> = new Set(['failed_login', 'password_change', 'delete', 'folder_purge', 'export']);
