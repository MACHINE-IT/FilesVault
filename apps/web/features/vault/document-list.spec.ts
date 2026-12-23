import { describe, expect, it } from 'vitest';
import { allTags, filterDocuments, parseExpiryFilter, parseSort, sortDocuments } from './document-list';
import type { VaultDocument } from './types';

const DAY = 86_400_000;
function doc(id: string, over: Partial<VaultDocument>): VaultDocument {
  return {
    id,
    folderId: 'f',
    title: id,
    fileName: `${id}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 1,
    expiresAt: null,
    createdAt: new Date(Date.now() - DAY).toISOString(),
    trashedAt: null,
    trashedWithFolder: false,
    metadata: {},
    tags: [],
    notes: '',
    reminderDays: null,
    scanStatus: 'unscanned',
    version: 1,
    versions: [],
    ...over,
  };
}
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString();

describe('sorting', () => {
  const docs = [
    doc('b', { sizeBytes: 5, expiresAt: inDays(40), createdAt: inDays(-3) }),
    doc('a', { sizeBytes: 9, expiresAt: null, createdAt: inDays(-1) }),
    doc('c', { sizeBytes: 1, expiresAt: inDays(5), createdAt: inDays(-2) }),
  ];
  it('sorts by each key', () => {
    expect(sortDocuments(docs, 'newest').map((d) => d.id)).toEqual(['a', 'c', 'b']);
    expect(sortDocuments(docs, 'oldest').map((d) => d.id)).toEqual(['b', 'c', 'a']);
    expect(sortDocuments(docs, 'name').map((d) => d.id)).toEqual(['a', 'b', 'c']);
    expect(sortDocuments(docs, 'size').map((d) => d.id)).toEqual(['a', 'b', 'c']);
  });
  it('puts documents without an expiry last when sorting by expiry', () => {
    expect(sortDocuments(docs, 'expiry').map((d) => d.id)).toEqual(['c', 'b', 'a']);
  });
  it('does not change the input', () => {
    const before = docs.map((d) => d.id);
    sortDocuments(docs, 'name');
    expect(docs.map((d) => d.id)).toEqual(before);
  });
  it('falls back to safe defaults for unknown URL values', () => {
    expect(parseSort('nonsense')).toBe('newest');
    expect(parseSort(null)).toBe('newest');
    expect(parseExpiryFilter('x')).toBe('all');
  });
});

describe('filtering', () => {
  const docs = [
    doc('expired', { expiresAt: inDays(-3), tags: ['tax'] }),
    doc('soon', { expiresAt: inDays(10) }),
    doc('later', { expiresAt: inDays(300), tags: ['tax', 'car'] }),
    doc('never', {}),
  ];
  it('filters by expiry state', () => {
    expect(filterDocuments(docs, { expiry: 'expired', tag: '' }).map((d) => d.id)).toEqual(['expired']);
    expect(filterDocuments(docs, { expiry: 'expiring', tag: '' }).map((d) => d.id)).toEqual(['soon']);
    expect(filterDocuments(docs, { expiry: 'none', tag: '' }).map((d) => d.id)).toEqual(['never']);
    expect(filterDocuments(docs, { expiry: 'all', tag: '' })).toHaveLength(4);
  });
  it('filters by tag and combines with expiry', () => {
    expect(filterDocuments(docs, { expiry: 'all', tag: 'tax' }).map((d) => d.id)).toEqual(['expired', 'later']);
    expect(filterDocuments(docs, { expiry: 'expired', tag: 'car' })).toEqual([]);
  });
  it('lists each tag once, sorted', () => {
    expect(allTags(docs)).toEqual(['car', 'tax']);
  });
});
