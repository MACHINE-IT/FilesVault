import { describe, expect, it } from 'vitest';
import { allFolderIds, buildBranch, filterBranch } from './tree';
import type { VaultDocument, VaultFolder } from './types';

const folder = (id: string, parentId: string | null, position: number): VaultFolder => ({ id, name: id, category: 'vehicle', parentId, position, documentCount: 0, subfolderCount: 0 });
const doc = (id: string, folderId: string) => ({ id, folderId, title: id }) as VaultDocument;

const folders = [folder('bike', 'vehicles', 2), folder('car', 'vehicles', 1), folder('insurance', 'car', 1), folder('medical', null, 2), folder('vehicles', null, 1)];
const documents = [doc('licence', 'vehicles'), doc('policy', 'insurance'), doc('report', 'medical')];
const byTitle = (q: string) => ({ q, matches: (d: VaultDocument) => d.title.includes(q), folderNamesCount: true });

describe('buildBranch', () => {
  it('nests folders in stored order and counts documents at every level', () => {
    const all = buildBranch(folders, documents, null);
    expect(allFolderIds(all)).toEqual(['vehicles', 'car', 'insurance', 'bike', 'medical']);
    expect(all.children[0]).toMatchObject({ totalDocuments: 2, documents: [{ id: 'licence' }] });
  });

  it('shows only what is inside the given folder', () => {
    const branch = buildBranch(folders, documents, 'vehicles');
    expect(allFolderIds(branch)).toEqual(['car', 'insurance', 'bike']);
    expect(branch.documents.map((d) => d.id)).toEqual(['licence']);
  });
});

describe('filterBranch', () => {
  const all = buildBranch(folders, documents, null);

  it('keeps the folders that lead to a match, opened, and drops the rest', () => {
    const found = filterBranch(all, byTitle('policy'));
    expect(allFolderIds(found)).toEqual(['vehicles', 'car', 'insurance']);
    expect([...found.open].sort()).toEqual(['car', 'insurance', 'vehicles']);
    expect(found).toMatchObject({ documentMatches: 1, folderMatches: 0 });
    expect(found.children[0]?.documents).toEqual([]);
  });

  it('a folder found by name keeps its contents', () => {
    const found = filterBranch(all, byTitle('car'));
    expect(allFolderIds(found)).toEqual(['vehicles', 'car', 'insurance']);
    expect(found.folderMatches).toBe(1);
    expect(found.open.has('car')).toBe(false);
  });

  it('ignores folder names when only documents can match', () => {
    expect(filterBranch(all, { q: 'car', matches: () => false, folderNamesCount: false }).children).toEqual([]);
  });
});
