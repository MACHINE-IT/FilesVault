import { MAX_FOLDER_DEPTH } from '@filesvault/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import * as api from './api';
import { childrenOf } from './folders';
import { db, resetDb } from './mock-db';

const noProgress = { onProgress: () => undefined, signal: new AbortController().signal };
const pdf = (name: string, bytes = 100) => new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });

beforeEach(() => resetDb());

describe('folders', () => {
  it('creates a subfolder that takes its parent category', async () => {
    const sub = await api.createFolder({ name: 'Scans', parentId: 'f-medical', category: 'custom' });
    expect(sub.category).toBe('medical');
    expect(sub.parentId).toBe('f-medical');
  });

  it('rejects an empty name, a duplicate name and a folder that is too deep', async () => {
    await expect(api.createFolder({ name: '  ', parentId: null, category: 'custom' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(api.createFolder({ name: 'lab REPORTS', parentId: 'f-medical', category: 'custom' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    let parentId = 'f-lab'; // level 2
    for (let level = 3; level <= MAX_FOLDER_DEPTH; level += 1) parentId = (await api.createFolder({ name: `L${level}`, parentId })).id;
    await expect(api.createFolder({ name: 'Too deep', parentId })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('renames a folder', async () => {
    await api.renameFolder('f-lab', 'Test results');
    expect((await api.getFolder('f-lab')).name).toBe('Test results');
  });

  const childNames = async (parentId: string | null) => childrenOf(await api.listFolders(), parentId).map((f) => f.name);

  it('puts a new subfolder last, whatever its name', async () => {
    await api.createFolder({ name: 'Aeroplane', parentId: 'f-vehicle' });
    expect(await childNames('f-vehicle')).toEqual(['Car', 'Bike', 'Aeroplane']);
  });

  it('moves a branch, updating the category and dropping details that do not apply', async () => {
    await api.moveFolder('f-car', 'f-medical');
    expect(await childNames('f-medical')).toEqual(['Lab reports', 'Car']);
    expect((await api.getFolder('f-car-service')).category).toBe('medical');
    expect(db.documents.find((d) => d.id === 'd3')?.metadata).toEqual({});
    await api.moveFolder('f-car', null);
    expect((await childNames(null)).at(-1)).toBe('Car');
  });

  it('refuses a move into its own branch or onto a taken name', async () => {
    await expect(api.moveFolder('f-vehicle', 'f-car-service')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await api.createFolder({ name: 'car', parentId: 'f-medical' });
    await expect(api.moveFolder('f-car', 'f-medical')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('deletes and restores a folder as one unit: same places, empty subfolders included', async () => {
    const before = await api.listFolders();
    expect(await api.deleteFolder('f-vehicle')).toEqual({ documents: 2 }); // one directly inside, one in Car
    await expect(api.getFolder('f-bike')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const trash = await api.listTrash();
    expect(trash.folders).toMatchObject([{ id: 'f-vehicle', subfolderCount: 3, purgeCount: 2 }]);
    expect(trash.folders[0]?.documents).toHaveLength(2);
    expect(trash.documents).toEqual([]);
    await api.restoreFolder('f-vehicle');
    expect(await api.listFolders()).toEqual(before);
    expect((await api.listTrash()).folders).toEqual([]);
  });

  it('leaves in trash what was already there before the folder was deleted', async () => {
    await api.trashDocument('d2');
    await api.deleteFolder('f-bike');
    await api.deleteFolder('f-vehicle');
    await api.restoreFolder('f-vehicle');
    const trash = await api.listTrash();
    expect(trash.folders.map((f) => f.id)).toEqual(['f-bike']);
    expect(trash.documents.map((d) => d.id)).toEqual(['d2']);
    expect(await childNames('f-vehicle')).toEqual(['Car']);
  });

  it('restoring one document brings back only the folders it needs; the rest stays restorable', async () => {
    await api.deleteFolder('f-vehicle');
    await api.restoreDocument('d3'); // in Vehicle > Car
    expect(await childNames('f-vehicle')).toEqual(['Car']);
    expect((await api.listDocuments({ under: 'f-vehicle' })).map((d) => d.id)).toEqual(['d3']);
    const trash = await api.listTrash();
    expect(trash.folders.map((f) => f.id).sort()).toEqual(['f-bike', 'f-car-service']);
    expect(trash.documents.map((d) => d.id)).toEqual(['d2']);
    await api.restoreFolder('f-bike');
    expect(await childNames('f-vehicle')).toEqual(['Car', 'Bike']);
  });

  it('adds a number when the name was taken in the meantime', async () => {
    await api.deleteFolder('f-bike');
    await api.createFolder({ name: 'bike', parentId: 'f-vehicle' });
    await api.restoreFolder('f-bike');
    expect((await api.getFolder('f-bike')).name).toBe('Bike (2)');
  });

  it('deletes a folder for good only from trash, with every document still in it', async () => {
    await expect(api.purgeFolder('f-vehicle')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await api.trashDocument('d2');
    await api.deleteFolder('f-vehicle');
    expect((await api.listTrash()).folders[0]).toMatchObject({ purgeCount: 2 });
    await api.purgeFolder('f-vehicle');
    expect(db.folders.some((f) => ['f-vehicle', 'f-car', 'f-bike', 'f-car-service'].includes(f.id))).toBe(false);
    expect(await api.listTrash()).toEqual({ folders: [], documents: [] });
  });

  it('counts documents in subfolders under each top-level folder', async () => {
    expect((await api.getSummary()).byFolder.find((f) => f.id === 'f-vehicle')).toMatchObject({ name: 'Vehicle', count: 2 });
  });
});

describe('documents', () => {
  it('moving to another category drops the fields that do not apply', async () => {
    const result = await api.moveDocument('d4', 'f-medical'); // insurance policy -> medical
    expect(result.dropped.sort()).toEqual(['policyNumber', 'provider']);
    const moved = db.documents.find((d) => d.id === 'd4');
    expect(moved?.folderId).toBe('f-medical');
    expect(moved?.metadata).toEqual({});
  });

  it('moving within a category keeps the details', async () => {
    const result = await api.moveDocument('d6', 'f-medical');
    expect(result.dropped).toEqual([]);
    expect(db.documents.find((d) => d.id === 'd6')?.metadata).toEqual({ patientName: 'A. Sample' });
  });

  it('validates and normalises tags and notes on update', async () => {
    const d = db.documents[0]!;
    const base = { title: d.title, expiresAt: d.expiresAt, metadata: d.metadata, tags: [' Tax ', 'tax', 'ID'], notes: ' hello ', reminderDays: 14 as const };
    await api.updateDocument(d.id, base);
    expect(db.documents[0]).toMatchObject({ tags: ['tax', 'id'], notes: 'hello', reminderDays: 14 });
    await expect(api.updateDocument(d.id, { ...base, tags: ['<b>'] })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(api.updateDocument(d.id, { ...base, title: '   ' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('searches titles, tags and notes', async () => {
    expect((await api.listDocuments({ q: 'renew at least' })).map((d) => d.id)).toEqual(['d1']);
    expect((await api.listDocuments({ q: 'annual-checkup' })).map((d) => d.id)).toEqual(['d6']);
  });
});

describe('replace and versions', () => {
  it('keeps the earlier version and counts it toward storage', async () => {
    const before = api.usedBytes();
    const sizeBefore = db.documents.find((d) => d.id === 'd1')?.sizeBytes ?? 0;
    await api.replaceDocumentFile('d1', pdf('passport-new.pdf', 500), noProgress);
    const d = db.documents.find((x) => x.id === 'd1');
    expect(d).toMatchObject({ version: 2, fileName: 'passport-new.pdf', sizeBytes: 500, scanStatus: 'unscanned' });
    expect(d?.versions).toHaveLength(1);
    expect(d?.versions[0]).toMatchObject({ version: 1, sizeBytes: sizeBefore });
    expect(api.usedBytes()).toBe(before + 500);
  });

  it('refuses a replacement that does not fit, a wrong type and an oversize file', async () => {
    db.quotaBytes = api.usedBytes() + 10;
    await expect(api.replaceDocumentFile('d1', pdf('x.pdf', 100), noProgress)).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
    await expect(api.replaceDocumentFile('d1', new File(['x'], 'x.txt', { type: 'text/plain' }), noProgress)).rejects.toMatchObject({ code: 'UNSUPPORTED_TYPE' });
    db.quotaBytes = 1e12;
    await expect(api.replaceDocumentFile('d1', pdf('big.pdf', 21 * 1024 * 1024), noProgress)).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
  });

  it('can be cancelled without changing anything', async () => {
    const ctl = new AbortController();
    ctl.abort();
    await expect(api.replaceDocumentFile('d1', pdf('x.pdf'), { onProgress: () => undefined, signal: ctl.signal })).rejects.toMatchObject({ code: 'ABORTED' });
    expect(db.documents.find((d) => d.id === 'd1')?.version).toBe(1);
  });

  it('deleting for good frees the earlier versions too', async () => {
    await api.replaceDocumentFile('d1', pdf('x.pdf', 50), noProgress);
    await api.trashDocument('d1');
    await api.purgeDocument('d1');
    expect(db.files.has('d1@1')).toBe(false);
    expect(db.documents.some((d) => d.id === 'd1')).toBe(false);
  });
});

describe('reminders, activity and storage', () => {
  it('lists expired documents and those inside their window, soonest first', async () => {
    const reminders = await api.listReminders();
    const ids = reminders.map((r) => r.document.id);
    expect(ids).toContain('d8'); // expired
    expect(ids).toContain('d1'); // 12 days left, 60-day reminder
    expect(ids).not.toContain('d5'); // 330 days left
    const days = reminders.map((r) => r.daysLeft);
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });

  it('respects a per-document reminder shorter than the default', async () => {
    const d = db.documents.find((x) => x.id === 'd4')!; // 24 days left, default 30
    expect((await api.listReminders()).some((r) => r.document.id === 'd4')).toBe(true);
    d.reminderDays = 7;
    expect((await api.listReminders()).some((r) => r.document.id === 'd4')).toBe(false);
  });

  it('records actions in the activity log and filters them, newest first', async () => {
    await api.trashDocument('d2');
    const all = await api.listActivity();
    expect(all[0]).toMatchObject({ action: 'trash', subject: 'Driving licence' });
    expect((await api.listActivity({ action: 'failed_login' })).every((a) => a.action === 'failed_login')).toBe(true);
    expect(await api.listActivity({ limit: 2 })).toHaveLength(2);
  });

  it('blocks uploads that would pass the storage quota', async () => {
    db.quotaBytes = api.usedBytes() + 10;
    await expect(
      api.uploadDocument({ file: pdf('a.pdf', 100), folderId: 'f-personal', title: 'A', expiresAt: null, metadata: {} }, noProgress),
    ).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
  });
});
