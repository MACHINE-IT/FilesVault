/**
 * Data access for the vault UI. Today it reads the in-memory mock; later each function becomes a
 * fetch to /api/v1 (same-origin, cookie session). Errors must keep the ApiError shape.
 */
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_BYTES,
  FOLDER_POSITION_STEP,
  MAX_FOLDERS_PER_USER,
  MAX_FOLDER_DEPTH,
  TRASH_RETENTION_DAYS,
  categoryMetadataSchemas,
  documentTitleSchema,
  folderNameKey,
  folderNameSchema,
  metadataSchemaFor,
  notesSchema,
  reminderDaysSchema,
  tagsSchema,
  uniqueFolderName,
  type AllowedMimeType,
  type FolderCategory,
} from '@filesvault/shared';
import { db, folderWithCount, logActivity, newId, type FolderRecord } from './mock-db';
import { matchesText } from './document-list';
import { childrenOf, depthOf, droppedMetadataKeys, heightOf, pathTo, subtreeIds } from './folders';
import type {
  ActivityAction,
  ActivityEntry,
  AppReminder,
  ReminderDays,
  Trash,
  TrashItem,
  UpdateDocumentInput,
  UploadInput,
  VaultDocument,
  VaultFolder,
  VaultSummary,
} from './types';
import { daysUntil, expiryState } from '@/lib/format';

export class ApiError extends Error {
  constructor(
    public readonly code:
      | 'NOT_FOUND'
      | 'QUOTA_EXCEEDED'
      | 'FILE_TOO_LARGE'
      | 'UNSUPPORTED_TYPE'
      | 'ABORTED'
      | 'INVALID_INPUT'
      | 'WRONG_PASSWORD'
      | 'UNAUTHENTICATED'
      | 'REAUTH_REQUIRED'
      | 'RATE_LIMITED'
      | 'ACCOUNT_LOCKED'
      | 'NETWORK'
      | 'SERVER',
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const instant = process.env.NODE_ENV === 'test';
export const wait = (ms: number) => (instant ? Promise.resolve() : new Promise<void>((resolve) => setTimeout(resolve, ms)));
export const latency = () => wait(250 + Math.random() * 250);

function active(): VaultDocument[] {
  return db.documents.filter((d) => d.trashedAt === null);
}

function liveFolders(): FolderRecord[] {
  return db.folders.filter((f) => f.deletedAt === null);
}

/** Bytes used, counting earlier versions: they stay in storage until the document is deleted for good. */
export function usedBytes(): number {
  return db.documents.reduce((sum, d) => sum + d.sizeBytes + d.versions.reduce((s, v) => s + v.sizeBytes, 0), 0);
}

// ---------- Folders ----------

export async function listFolders(): Promise<VaultFolder[]> {
  await latency();
  return liveFolders().map(folderWithCount);
}

export async function getFolder(id: string): Promise<VaultFolder> {
  await latency();
  const folder = liveFolders().find((f) => f.id === id);
  if (!folder) throw new ApiError('NOT_FOUND', 'Folder not found');
  return folderWithCount(folder);
}

function findFolder(id: string): FolderRecord {
  const folder = liveFolders().find((f) => f.id === id);
  if (!folder) throw new ApiError('NOT_FOUND', 'Folder not found');
  return folder;
}

function siblingKeys(parentId: string | null, ignoreId?: string): Set<string> {
  return new Set(liveFolders().filter((f) => f.id !== ignoreId && f.parentId === parentId).map((f) => folderNameKey(f.name)));
}

function checkFolderName(name: string, parentId: string | null, ignoreId?: string): string {
  const parsed = folderNameSchema.safeParse(name);
  if (!parsed.success) throw new ApiError('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Check the folder name.');
  if (siblingKeys(parentId, ignoreId).has(folderNameKey(parsed.data))) throw new ApiError('INVALID_INPUT', 'A folder with this name already exists here.');
  return parsed.data;
}

/** After the last sibling. Siblings in trash count, so a restored folder keeps its place. */
function lastPosition(parentId: string | null): number {
  return Math.max(0, ...db.folders.filter((f) => f.parentId === parentId).map((f) => f.position)) + FOLDER_POSITION_STEP;
}

const TOO_DEEP = `Folders can go ${MAX_FOLDER_DEPTH} levels deep.`;

/** A subfolder always takes its parent's category, so the same detail fields apply throughout a branch. */
export async function createFolder(input: { name: string; parentId: string | null; category?: FolderCategory }): Promise<VaultFolder> {
  await latency();
  const parent = input.parentId ? findFolder(input.parentId) : null;
  if (parent && depthOf(db.folders, parent.id) >= MAX_FOLDER_DEPTH) throw new ApiError('INVALID_INPUT', TOO_DEEP);
  if (db.folders.length >= MAX_FOLDERS_PER_USER) {
    throw new ApiError('INVALID_INPUT', `You can have up to ${MAX_FOLDERS_PER_USER} folders, counting those in trash.`);
  }
  const name = checkFolderName(input.name, input.parentId);
  const record: FolderRecord = {
    id: newId(),
    name,
    category: parent?.category ?? input.category ?? 'custom',
    parentId: input.parentId,
    position: lastPosition(input.parentId),
    deletedAt: null,
    trashedWith: null,
  };
  db.folders.push(record);
  logActivity('folder_create', name);
  return folderWithCount(record);
}

export async function renameFolder(id: string, name: string): Promise<void> {
  await latency();
  const folder = findFolder(id);
  folder.name = checkFolderName(name, folder.parentId, id);
  logActivity('folder_rename', folder.name);
}

/** Moves a folder with everything under it, to the end of the target. `null` is the top level. */
export async function moveFolder(id: string, parentId: string | null): Promise<{ targetName: string | null }> {
  await latency();
  const folder = findFolder(id);
  const target = parentId ? findFolder(parentId) : null;
  if (folder.parentId === parentId) return { targetName: target?.name ?? null };
  const branch = subtreeIds(db.folders, id); // folders in trash move along: they still belong under this one
  if (target && branch.includes(target.id)) throw new ApiError('INVALID_INPUT', 'A folder cannot be moved into itself or one of its subfolders.');
  if ((target ? depthOf(db.folders, target.id) : 0) + heightOf(db.folders, id) > MAX_FOLDER_DEPTH) throw new ApiError('INVALID_INPUT', TOO_DEEP);
  checkFolderName(folder.name, parentId, id);

  folder.position = lastPosition(parentId);
  folder.parentId = parentId;
  const category = target?.category ?? folder.category;
  const inside = new Set(branch);
  for (const f of db.folders) if (inside.has(f.id)) f.category = category;
  for (const d of db.documents) if (inside.has(d.folderId)) keepAllowedMetadata(d, category);
  logActivity('folder_move', folder.name);
  return { targetName: target?.name ?? null };
}

/** Moves a folder, its subfolders and the documents inside to trash, as one unit. Returns how many documents moved. */
export async function deleteFolder(id: string): Promise<{ documents: number }> {
  await latency();
  const folder = findFolder(id);
  const ids = new Set(subtreeIds(liveFolders(), id));
  const now = new Date().toISOString();
  let documents = 0;
  for (const f of db.folders) {
    if (ids.has(f.id)) Object.assign(f, { deletedAt: now, trashedWith: id });
  }
  for (const d of active()) {
    if (!ids.has(d.folderId)) continue;
    Object.assign(d, { trashedAt: now, trashedWithFolder: true });
    documents += 1;
  }
  logActivity('folder_delete', folder.name);
  return { documents };
}

/** Puts one folder back, with a free name if its own was taken in the meantime. */
function reviveFolder(f: FolderRecord): void {
  f.name = uniqueFolderName(f.name, siblingKeys(f.parentId));
  f.deletedAt = null;
  f.trashedWith = null;
}

/**
 * Brings back deleted parents so there is somewhere to restore into. Only the folders themselves: the
 * rest of what was deleted with them stays in trash and can still be restored on its own.
 */
function reviveParents(path: FolderRecord[]): void {
  const leaving = path.filter((f) => f.deletedAt !== null);
  const batches = new Set(leaving.map((f) => f.trashedWith));
  const leavingIds = new Set(leaving.map((f) => f.id));
  const staying = db.folders.filter((f) => f.trashedWith !== null && batches.has(f.trashedWith) && !leavingIds.has(f.id));
  const stayingIds = new Set(staying.map((f) => f.id));
  const tops = staying.map((f) => ({ f, top: pathTo(db.folders, f.id).find((p) => stayingIds.has(p.id) && p.trashedWith === f.trashedWith)?.id ?? f.id }));
  for (const { f, top } of tops) f.trashedWith = top;
  for (const d of db.documents) if (leavingIds.has(d.folderId)) d.trashedWithFolder = false;
  leaving.forEach(reviveFolder);
}

/** Restores a deleted folder with the same structure, empty subfolders included. */
export async function restoreFolder(id: string): Promise<void> {
  await latency();
  const folder = db.folders.find((f) => f.id === id && f.trashedWith === id);
  if (!folder) throw new ApiError('NOT_FOUND', 'Folder not found');
  const batch = db.folders.filter((f) => f.trashedWith === id);
  const ids = new Set(batch.map((f) => f.id));
  reviveParents(pathTo(db.folders, id).slice(0, -1));
  batch.forEach(reviveFolder);
  for (const d of db.documents) {
    if (ids.has(d.folderId) && d.trashedWithFolder) Object.assign(d, { trashedAt: null, trashedWithFolder: false });
  }
  logActivity('folder_restore', folder.name);
}

function removeForGood(d: VaultDocument): void {
  db.documents = db.documents.filter((x) => x.id !== d.id);
  db.files.delete(d.id);
  for (const v of d.versions) db.files.delete(`${d.id}@${v.version}`);
}

/** Deletes a folder that is in trash, for good, with everything still under it. */
export async function purgeFolder(id: string): Promise<void> {
  await latency();
  const folder = db.folders.find((f) => f.id === id && f.trashedWith === id);
  if (!folder) throw new ApiError('NOT_FOUND', 'Folder not found');
  const ids = new Set(subtreeIds(db.folders, id));
  db.documents.filter((d) => ids.has(d.folderId)).forEach(removeForGood);
  db.folders = db.folders.filter((f) => !ids.has(f.id));
  logActivity('folder_purge', folder.name);
}

// ---------- Documents ----------

/** `under` includes documents in every subfolder, at any level. */
export async function listDocuments(opts: { under?: string; q?: string } = {}): Promise<VaultDocument[]> {
  await latency();
  const q = opts.q?.trim().toLowerCase() ?? '';
  const inside = opts.under ? new Set(subtreeIds(liveFolders(), opts.under)) : null;
  return active()
    .filter((d) => inside?.has(d.folderId) ?? true)
    .filter((d) => matchesText(d, q))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listTrash(): Promise<Trash> {
  await latency();
  const newestFirst = (a: { trashedAt: string | null }, b: { trashedAt: string | null }) => (b.trashedAt ?? '').localeCompare(a.trashedAt ?? '');
  const byId = new Map(db.folders.map((f) => [f.id, f]));
  const items: TrashItem[] = db.documents
    .filter((d) => d.trashedAt !== null)
    .sort(newestFirst)
    .map((d) => ({ ...d, folderName: byId.get(d.folderId)?.name ?? 'Unknown folder', folderDeleted: byId.get(d.folderId)?.deletedAt !== null }));
  const folders = db.folders
    .filter((f) => f.trashedWith === f.id)
    .map((f) => {
      const batch = new Set(db.folders.filter((x) => x.trashedWith === f.id).map((x) => x.id));
      const everything = new Set(subtreeIds(db.folders, f.id));
      return {
        id: f.id,
        name: f.name,
        category: f.category,
        parentName: f.parentId ? (byId.get(f.parentId)?.name ?? null) : null,
        trashedAt: f.deletedAt ?? '',
        subfolderCount: batch.size - 1,
        documents: items.filter((d) => d.trashedWithFolder && batch.has(d.folderId)),
        purgeCount: items.filter((d) => everything.has(d.folderId)).length,
      };
    })
    .sort(newestFirst);
  return { folders, documents: items.filter((d) => !d.trashedWithFolder) };
}

export async function getSummary(): Promise<VaultSummary> {
  await latency();
  const docs = active();
  const byExpiry = (a: VaultDocument, b: VaultDocument) => (a.expiresAt ?? '').localeCompare(b.expiresAt ?? '');
  const live = liveFolders();
  return {
    totalDocuments: docs.length,
    storageUsedBytes: usedBytes(),
    quotaBytes: db.quotaBytes,
    expiringSoon: docs.filter((d) => expiryState(d.expiresAt).kind === 'expiring').sort(byExpiry),
    expired: docs.filter((d) => expiryState(d.expiresAt).kind === 'expired').sort(byExpiry),
    recent: [...docs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
    byFolder: childrenOf(live, null).map((f) => {
      const inside = new Set(subtreeIds(live, f.id));
      return { id: f.id, name: f.name, category: f.category, count: docs.filter((d) => inside.has(d.folderId)).length };
    }),
  };
}

/** Append-only: there is no function to change or remove an entry. */
export async function listActivity(opts: { limit?: number; action?: ActivityAction } = {}): Promise<ActivityEntry[]> {
  await latency();
  const entries = db.activity.filter((a) => !opts.action || a.action === opts.action).sort((a, b) => b.at.localeCompare(a.at));
  return entries.slice(0, opts.limit ?? 200);
}

/** Documents that are expired or inside their reminder window, soonest first. */
export async function listReminders(): Promise<AppReminder[]> {
  await latency();
  return active()
    .filter((d) => d.expiresAt !== null)
    .map((document) => ({ document, daysLeft: daysUntil(document.expiresAt as string) }))
    .filter(({ document, daysLeft }) => daysLeft <= (document.reminderDays ?? db.reminderDays))
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

function findDoc(id: string): VaultDocument {
  const found = db.documents.find((d) => d.id === id);
  if (!found) throw new ApiError('NOT_FOUND', 'Document not found');
  return found;
}

export async function trashDocument(id: string): Promise<void> {
  await latency();
  const d = findDoc(id);
  d.trashedAt = new Date().toISOString();
  logActivity('trash', d.title);
}

export async function restoreDocument(id: string): Promise<void> {
  await latency();
  const d = findDoc(id);
  reviveParents(pathTo(db.folders, d.folderId));
  Object.assign(d, { trashedAt: null, trashedWithFolder: false });
  logActivity('restore', d.title);
}

export async function purgeDocument(id: string): Promise<void> {
  await latency();
  const d = findDoc(id);
  removeForGood(d);
  logActivity('delete', d.title);
}

/** Same rules the server will apply: a required title, only the folder category's fields, clean tags. */
function checkDetails(folderId: string, input: UpdateDocumentInput): UpdateDocumentInput {
  const folder = db.folders.find((f) => f.id === folderId);
  if (!folder) throw new ApiError('NOT_FOUND', 'Folder not found');
  const title = documentTitleSchema.safeParse(input.title);
  const metadata = metadataSchemaFor(folder.category).safeParse(input.metadata);
  const tags = tagsSchema.safeParse(input.tags);
  const notes = notesSchema.safeParse(input.notes);
  const reminder = reminderDaysSchema.safeParse(input.reminderDays);
  if (!title.success) throw new ApiError('INVALID_INPUT', title.error.issues[0]?.message ?? 'Check the title.');
  if (!tags.success) throw new ApiError('INVALID_INPUT', tags.error.issues[0]?.message ?? 'Check the tags.');
  if (!notes.success) throw new ApiError('INVALID_INPUT', notes.error.issues[0]?.message ?? 'Check the notes.');
  if (!metadata.success || !reminder.success) throw new ApiError('INVALID_INPUT', 'Check the details.');
  return {
    title: title.data,
    expiresAt: input.expiresAt,
    metadata: metadata.data as Record<string, string>,
    tags: tags.data,
    notes: notes.data,
    reminderDays: reminder.data,
  };
}

export async function updateDocument(id: string, input: UpdateDocumentInput): Promise<void> {
  await latency();
  const d = findDoc(id);
  Object.assign(d, checkDetails(d.folderId, input));
  logActivity('edit', d.title);
}

function keepAllowedMetadata(d: VaultDocument, category: FolderCategory): void {
  const allowed = new Set(Object.keys(categoryMetadataSchemas[category].shape));
  d.metadata = Object.fromEntries(Object.entries(d.metadata).filter(([key]) => allowed.has(key)));
}

/** Moving to a folder of another category drops the detail fields that do not apply there. */
export async function moveDocument(id: string, folderId: string): Promise<{ folderName: string; dropped: string[] }> {
  await latency();
  const d = findDoc(id);
  const target = liveFolders().find((f) => f.id === folderId);
  if (!target) throw new ApiError('NOT_FOUND', 'Folder not found');
  const dropped = droppedMetadataKeys(d.metadata, target.category);
  keepAllowedMetadata(d, target.category);
  d.folderId = folderId;
  logActivity('move', d.title);
  return { folderName: target.name, dropped };
}

/**
 * A fresh URL on every call, like the presigned URL the API will issue. Returns null for sample
 * documents, which have no file. The caller must revoke the URL. Pass `version` for an earlier version.
 */
export async function getFileUrl(id: string, version?: number): Promise<string | null> {
  const d = findDoc(id);
  const old = version !== undefined && version !== d.version ? d.versions.find((v) => v.version === version) : undefined;
  const file = db.files.get(old ? `${id}@${old.version}` : id);
  return file ? URL.createObjectURL(new Blob([file], { type: old?.mimeType ?? d.mimeType })) : null;
}

export async function recordDownload(id: string): Promise<void> {
  logActivity('download', findDoc(id).title);
}

export async function getReminderDays(): Promise<ReminderDays> {
  await latency();
  return db.reminderDays;
}

export async function setReminderDays(days: ReminderDays): Promise<void> {
  await latency();
  db.reminderDays = days;
}

/** Marks a document as viewed. The real API writes an audit entry and returns a short-lived presigned URL. */
export async function recordView(id: string): Promise<void> {
  const d = findDoc(id);
  logActivity('view', d.title);
}

export function trashPurgeDate(trashedAt: string): string {
  return new Date(new Date(trashedAt).getTime() + TRASH_RETENTION_DAYS * 86_400_000).toISOString();
}

// ---------- Upload and replace ----------

/** Why this file can never be stored, if so. The server stays authoritative on limits. */
function checkFile(file: File, extraBytes = 0): void {
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) throw new ApiError('UNSUPPORTED_TYPE', 'This file type is not supported.');
  if (file.size > MAX_FILE_BYTES) throw new ApiError('FILE_TOO_LARGE', 'This file is larger than the 20 MB limit.');
  if (usedBytes() + extraBytes + file.size > db.quotaBytes) {
    throw new ApiError('QUOTA_EXCEEDED', 'Not enough storage left. Move something to trash or delete it for good.');
  }
}

async function simulateTransfer(opts: { onProgress: (percent: number) => void; signal: AbortSignal }): Promise<void> {
  for (let p = 0; p <= 100; p += 10) {
    if (opts.signal.aborted) throw new ApiError('ABORTED', 'Upload cancelled');
    opts.onProgress(p);
    await wait(120);
  }
  // Cancel can arrive during the last tick: check again before saving anything.
  if (opts.signal.aborted) throw new ApiError('ABORTED', 'Upload cancelled');
}

/** Simulated presigned upload with progress. */
export async function uploadDocument(
  input: UploadInput,
  opts: { onProgress: (percent: number) => void; signal: AbortSignal },
): Promise<VaultDocument> {
  const { file, folderId } = input;
  checkFile(file);
  const details = checkDetails(folderId, { ...input, tags: [], notes: '', reminderDays: null });
  await simulateTransfer(opts);
  const created: VaultDocument = {
    id: newId(),
    folderId,
    fileName: file.name,
    mimeType: file.type as AllowedMimeType,
    sizeBytes: file.size,
    ...details,
    createdAt: new Date().toISOString(),
    trashedAt: null,
    trashedWithFolder: false,
    scanStatus: 'unscanned',
    version: 1,
    versions: [],
  };
  db.documents.push(created);
  db.files.set(created.id, file);
  logActivity('upload', created.title);
  return created;
}

/** Replaces the file and keeps the old one as an earlier version. */
export async function replaceDocumentFile(
  id: string,
  file: File,
  opts: { onProgress: (percent: number) => void; signal: AbortSignal },
): Promise<VaultDocument> {
  const d = findDoc(id);
  checkFile(file);
  await simulateTransfer(opts);
  const previous = db.files.get(id);
  d.versions.unshift({ version: d.version, fileName: d.fileName, mimeType: d.mimeType, sizeBytes: d.sizeBytes, replacedAt: new Date().toISOString() });
  if (previous) db.files.set(`${id}@${d.version}`, previous);
  d.version += 1;
  d.fileName = file.name;
  d.mimeType = file.type as AllowedMimeType;
  d.sizeBytes = file.size;
  d.scanStatus = 'unscanned';
  db.files.set(id, file);
  logActivity('replace', d.title);
  return d;
}
