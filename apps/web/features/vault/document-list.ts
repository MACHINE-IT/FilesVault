import { expiryState } from '@/lib/format';
import type { VaultDocument } from './types';

export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name A to Z' },
  { value: 'expiry', label: 'Expiry date (soonest first)' },
  { value: 'size', label: 'Largest first' },
] as const;
export type SortKey = (typeof SORT_OPTIONS)[number]['value'];

export const EXPIRY_FILTERS = [
  { value: 'all', label: 'Any expiry' },
  { value: 'expiring', label: 'Expiring in 30 days' },
  { value: 'expired', label: 'Expired' },
  { value: 'none', label: 'No expiry date' },
] as const;
export type ExpiryFilter = (typeof EXPIRY_FILTERS)[number]['value'];

export function parseSort(value: string | null): SortKey {
  return SORT_OPTIONS.find((o) => o.value === value)?.value ?? 'newest';
}

export function parseExpiryFilter(value: string | null): ExpiryFilter {
  return EXPIRY_FILTERS.find((o) => o.value === value)?.value ?? 'all';
}

export function sortDocuments(docs: VaultDocument[], sort: SortKey): VaultDocument[] {
  const copy = [...docs];
  switch (sort) {
    case 'oldest':
      return copy.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    case 'name':
      return copy.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    case 'size':
      return copy.sort((a, b) => b.sizeBytes - a.sizeBytes);
    case 'expiry':
      // Documents without an expiry date go last.
      return copy.sort((a, b) => (a.expiresAt ?? '9999').localeCompare(b.expiresAt ?? '9999'));
    default:
      return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export function filterDocuments(docs: VaultDocument[], opts: { expiry: ExpiryFilter; tag: string }): VaultDocument[] {
  return docs.filter((d) => {
    if (opts.tag && !d.tags.includes(opts.tag)) return false;
    const kind = expiryState(d.expiresAt).kind;
    if (opts.expiry === 'none') return kind === 'none';
    if (opts.expiry === 'expired') return kind === 'expired';
    if (opts.expiry === 'expiring') return kind === 'expiring';
    return true;
  });
}

export function allTags(docs: VaultDocument[]): string[] {
  return [...new Set(docs.flatMap((d) => d.tags))].sort((a, b) => a.localeCompare(b));
}

/** `term` is lower case. An empty term matches everything. */
export function matchesText(doc: VaultDocument, term: string): boolean {
  return term === '' || [doc.title, doc.fileName, doc.notes, ...doc.tags].some((text) => text.toLowerCase().includes(term));
}
