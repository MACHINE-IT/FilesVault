/**
 * In-memory stand-in for the API. Lives only in the browser tab and resets on reload.
 * Replace `api.ts` calls with fetch('/api/v1/...') once the backend modules exist; nothing else should change.
 * All values here are fictional sample data.
 */
import { DEFAULT_QUOTA_BYTES, FOLDER_POSITION_STEP, type FolderCategory } from '@lifevault/shared';
import type { ActivityEntry, Profile, ReminderDays, SessionInfo, VaultDocument, VaultFolder } from './types';

const DAY = 86_400_000;
const PDF = 'application/pdf' as const;
const JPG = 'image/jpeg' as const;

function daysFromNow(n: number): string {
  return new Date(Date.now() + n * DAY).toISOString();
}

export function newId(): string {
  return Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

/** The stored shape of a folder. Mirrors apps/api/src/database/folder.schema.ts. */
export interface FolderRecord {
  id: string;
  name: string;
  category: FolderCategory;
  parentId: string | null;
  position: number;
  deletedAt: string | null;
  /** The folder whose deletion put this one in trash (itself for the folder the user deleted). */
  trashedWith: string | null;
}

function folder(id: string, name: string, category: FolderCategory, order: number, parentId: string | null = null): FolderRecord {
  return { id, name, category, parentId, position: order * FOLDER_POSITION_STEP, deletedAt: null, trashedWith: null };
}

function doc(
  id: string,
  folderId: string,
  title: string,
  mimeType: VaultDocument['mimeType'],
  sizeKb: number,
  expiresInDays: number | null,
  createdDaysAgo: number,
  metadata: Record<string, string> = {},
  extra: Partial<Pick<VaultDocument, 'tags' | 'notes' | 'reminderDays'>> = {},
): VaultDocument {
  const ext = mimeType === PDF ? 'pdf' : mimeType === JPG ? 'jpg' : 'png';
  return {
    id,
    folderId,
    title,
    fileName: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${ext}`,
    mimeType,
    sizeBytes: sizeKb * 1024,
    expiresAt: expiresInDays === null ? null : daysFromNow(expiresInDays),
    createdAt: daysFromNow(-createdDaysAgo),
    trashedAt: null,
    trashedWithFolder: false,
    metadata,
    tags: extra.tags ?? [],
    notes: extra.notes ?? '',
    reminderDays: extra.reminderDays ?? null,
    scanStatus: 'unscanned',
    version: 1,
    versions: [],
  };
}

function createDb() {
  return {
    folders: [
      folder('f-medical', 'Medical', 'medical', 1),
      folder('f-vehicle', 'Vehicle', 'vehicle', 2),
      folder('f-property', 'Property', 'property', 3),
      folder('f-education', 'Education', 'education', 4),
      folder('f-finance', 'Finance', 'finance', 5),
      folder('f-insurance', 'Insurance', 'insurance', 6),
      folder('f-personal', 'Personal', 'personal', 7),
      folder('f-lab', 'Lab reports', 'medical', 1, 'f-medical'),
      folder('f-car', 'Car', 'vehicle', 1, 'f-vehicle'),
      folder('f-car-service', 'Service records', 'vehicle', 1, 'f-car'),
      folder('f-bike', 'Bike', 'vehicle', 2, 'f-vehicle'),
    ] as FolderRecord[],
    documents: [
      doc('d1', 'f-personal', 'Passport', PDF, 1840, 12, 90, {}, { tags: ['identity', 'travel'], notes: 'Renew at least 6 months before any international trip.', reminderDays: 60 }),
      doc('d2', 'f-vehicle', 'Driving licence', JPG, 920, 210, 60, { vehicleNumber: 'KA 01 AB 1234' }, { tags: ['identity'] }),
      doc('d3', 'f-car', 'Vehicle registration', PDF, 760, 800, 60, { vehicleNumber: 'KA 01 AB 1234' }),
      doc('d4', 'f-insurance', 'Car insurance policy', PDF, 2410, 24, 45, { provider: 'Example Insurance Co.', policyNumber: 'POL-0098-7712' }, { tags: ['car', 'renewal'] }),
      doc('d5', 'f-insurance', 'Health insurance', PDF, 1320, 330, 40, { provider: 'Example Health', policyNumber: 'HLT-5521-0043' }, { tags: ['family'] }),
      doc('d6', 'f-lab', 'Blood test report', PDF, 540, null, 20, { patientName: 'A. Sample' }, { tags: ['annual-checkup'] }),
      doc('d7', 'f-medical', 'Vaccination record', PDF, 380, null, 18, { patientName: 'A. Sample' }, { tags: ['family'] }),
      doc('d8', 'f-property', 'Rental agreement', PDF, 3120, -6, 150, { propertyName: '12 Example Street' }, { notes: 'Landlord asked for a renewed copy.' }),
      doc('d9', 'f-education', 'Degree certificate', PDF, 1100, null, 300, { institution: 'Example University' }, { tags: ['identity'] }),
      doc('d10', 'f-finance', 'Tax return 2025', PDF, 2050, null, 8, { institution: 'Example Bank' }, { tags: ['tax'] }),
      doc('d11', 'f-personal', 'Birth certificate', JPG, 1480, null, 200, {}, { tags: ['identity'] }),
      doc('d12', 'f-property', 'Property tax receipt', PDF, 410, 55, 5, { propertyName: '12 Example Street' }, { tags: ['tax'] }),
    ] as VaultDocument[],
    activity: [
      { id: 'a1', action: 'upload', subject: 'Tax return 2025', at: daysFromNow(-8) },
      { id: 'a2', action: 'view', subject: 'Passport', at: daysFromNow(-3) },
      { id: 'a3', action: 'upload', subject: 'Property tax receipt', at: daysFromNow(-5) },
      { id: 'a4', action: 'download', subject: 'Car insurance policy', at: daysFromNow(-1) },
      { id: 'a5', action: 'login', subject: '', at: daysFromNow(-2) },
      { id: 'a6', action: 'failed_login', subject: '', at: daysFromNow(-9) },
      { id: 'a7', action: 'password_change', subject: '', at: daysFromNow(-40) },
    ] as ActivityEntry[],
    quotaBytes: DEFAULT_QUOTA_BYTES,
    reminderDays: 30 as ReminderDays,
    profile: { name: 'Alex Sample', email: 'alex@example.com' } as Profile,
    sessions: [
      { id: 's1', device: 'Chrome on macOS', lastActiveAt: new Date().toISOString(), current: true },
      { id: 's2', device: 'Safari on iPhone', lastActiveAt: daysFromNow(-1), current: false },
      { id: 's3', device: 'Firefox on Windows', lastActiveAt: daysFromNow(-12), current: false },
    ] as SessionInfo[],
    /** Files uploaded in this tab, so preview and download work before real storage exists. Older versions are keyed `${id}@${version}`. */
    files: new Map<string, File>(),
  };
}

export const db = createDb();

/** Puts the sample data back. Used by tests. */
export function resetDb(): void {
  Object.assign(db, createDb());
}

export function logActivity(action: ActivityEntry['action'], subject = ''): void {
  db.activity.unshift({ id: newId(), action, subject, at: new Date().toISOString() });
}

export function folderWithCount(folder: FolderRecord): VaultFolder {
  return {
    id: folder.id,
    name: folder.name,
    category: folder.category,
    parentId: folder.parentId,
    position: folder.position,
    documentCount: db.documents.filter((d) => d.folderId === folder.id && d.trashedAt === null).length,
    subfolderCount: db.folders.filter((f) => f.parentId === folder.id && f.deletedAt === null).length,
  };
}
