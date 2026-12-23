'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronsDownUp, ChevronsUpDown, FilterX, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { allTags, EXPIRY_FILTERS, filterDocuments, matchesText, parseExpiryFilter, parseSort, SORT_OPTIONS, sortDocuments } from '../document-list';
import { setExpanded, useExpandedFolders } from '../expanded-folders';
import { depthOf } from '../folders';
import { useDocuments, useFolders } from '../hooks';
import { allFolderIds, buildBranch, filterBranch } from '../tree';
import type { VaultDocument, VaultFolder } from '../types';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { FolderDialogs, type FolderDialog } from './folder-dialogs';
import { ListSkeleton } from './list-skeleton';
import { MoveDocumentDialog } from './move-document-form';
import { PreviewDialog } from './preview-dialog';
import { TrashDialog } from './trash-dialog';
import { TreeColumns, TreeContext, TreeLevel } from './tree-rows';

type ParamKey = 'q' | 'doc' | 'sort' | 'expiry' | 'tag';

interface Props {
  /** The tree shows what is inside this folder. */
  root: VaultFolder;
  /** The folder a new subfolder is being named in. Held by the page so its own button can start it. */
  addingIn: string | null;
  onAddingChange: (folderId: string | null) => void;
  /** Shown when there is nothing here at all. */
  empty: React.ReactNode;
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Folders and documents as one thread: open a folder to see what is inside it, in place. */
export function VaultTree({ root, addingIn, onAddingChange, empty }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get('q') ?? '';
  const sort = parseSort(params.get('sort'));
  const expiry = parseExpiryFilter(params.get('expiry'));
  const tag = params.get('tag') ?? '';
  const openDocId = params.get('doc');

  const folders = useFolders();
  const docs = useDocuments({ under: root.id });
  const expanded = useExpandedFolders();
  const [trashing, setTrashing] = useState<VaultDocument | null>(null);
  const [moving, setMoving] = useState<VaultDocument | null>(null);
  const [dialog, setDialog] = useState<FolderDialog | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Opening and closing folders during a search applies to that search only.
  const filterKey = JSON.stringify([q.trim().toLowerCase(), expiry, tag]);
  const [searchToggles, setSearchToggles] = useState<{ key: string; open: Record<string, boolean> }>({ key: filterKey, open: {} });

  // Filters, sorting and the open document live in the URL so links and the back button work.
  function setParams(changes: Partial<Record<ParamKey, string | null>>, push = false) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const url = next.size ? `${pathname}?${next.toString()}` : pathname;
    if (push) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  }

  const rootId = root.id;
  const branch = useMemo(() => buildBranch(folders.data ?? [], sortDocuments(docs.data ?? [], sort), rootId), [folders.data, docs.data, sort, rootId]);
  const tags = useMemo(() => allTags(docs.data ?? []), [docs.data]);
  const term = q.trim().toLowerCase();
  const filtering = term !== '' || expiry !== 'all' || tag !== '';
  const filtered = useMemo(() => {
    if (!filtering) return null;
    const matches = new Set(filterDocuments(docs.data ?? [], { expiry, tag }).filter((d) => matchesText(d, term)).map((d) => d.id));
    return filterBranch(branch, { q: term, matches: (d) => matches.has(d.id), folderNamesCount: expiry === 'all' && tag === '' });
  }, [branch, docs.data, expiry, tag, term, filtering]);

  // After a folder is created, take the person to it.
  useEffect(() => {
    if (!justAdded) return;
    // The person may already be naming the next one: never take the focus out of an open name field.
    if (listRef.current?.querySelector('form')) return;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-tree-item="folder"][data-id="${CSS.escape(justAdded)}"]`);
    row?.focus();
    row?.scrollIntoView({ block: 'nearest' });
  }, [justAdded]);

  if (folders.isError || docs.isError) {
    return (
      <ErrorState
        title="We could not load this list"
        onRetry={() => {
          void folders.refetch();
          void docs.refetch();
        }}
      >
        Check your connection and try again.
      </ErrorState>
    );
  }
  if (folders.isPending || docs.isPending) return <ListSkeleton label="Loading folders and documents" />;

  const shown = filtered ?? branch;
  const nothingHere = branch.children.length === 0 && branch.documents.length === 0 && addingIn !== rootId;
  const nothingFound = filtered !== null && shown.children.length === 0 && shown.documents.length === 0;
  const folderIds = allFolderIds(branch);
  const allOpen = folderIds.length > 0 && folderIds.every((id) => expanded.has(id));
  const openDoc = docs.data.find((d) => d.id === openDocId) ?? null;
  const toggles = searchToggles.key === filterKey ? searchToggles.open : {};

  function isOpen(id: string): boolean {
    return filtered ? (toggles[id] ?? filtered.open.has(id)) : expanded.has(id);
  }
  function toggle(id: string, open: boolean) {
    if (filtered) setSearchToggles({ key: filterKey, open: { ...toggles, [id]: open } });
    else setExpanded([id], open);
  }

  /** Arrow keys move between rows; right and left open and close, as in a file manager. Tab still reaches every button. */
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const from = e.target as HTMLElement;
    if (!from.dataset.treeItem || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-tree-item]')];
    const at = items.indexOf(from);
    const { id, open } = from.dataset;
    const parentRow = () => from.closest('ul')?.closest('li')?.querySelector<HTMLElement>('[data-tree-item="folder"]');
    let target: HTMLElement | null | undefined;
    switch (e.key) {
      case 'ArrowDown':
        target = items[at + 1];
        break;
      case 'ArrowUp':
        target = items[at - 1];
        break;
      case 'Home':
        target = items[0];
        break;
      case 'End':
        target = items.at(-1);
        break;
      case 'ArrowRight':
        if (id && open === 'false') toggle(id, true);
        else if (open === 'true') target = items[at + 1];
        break;
      case 'ArrowLeft':
        if (id && open === 'true') toggle(id, false);
        else target = parentRow();
        break;
      default:
        return;
    }
    e.preventDefault();
    target?.focus();
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      {nothingHere ? (
        empty
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="grid gap-2 max-sm:col-span-2">
              <Label htmlFor="tree-search">Search</Label>
              <Input id="tree-search" type="search" autoComplete="off" placeholder="Folder, title, tag or note" value={q} onChange={(e) => setParams({ q: e.target.value })} />
            </div>
            <div className="grid gap-2 max-sm:col-span-2">
              <Label htmlFor="tree-sort">Sort documents by</Label>
              <Select id="tree-sort" value={sort} onChange={(e) => setParams({ sort: e.target.value === 'newest' ? null : e.target.value })}>
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="tree-expiry">Expiry</Label>
              <Select id="tree-expiry" value={expiry} onChange={(e) => setParams({ expiry: e.target.value === 'all' ? null : e.target.value })}>
                {EXPIRY_FILTERS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="tree-tag">Tag</Label>
              <Select id="tree-tag" value={tag} onChange={(e) => setParams({ tag: e.target.value || null })} disabled={tags.length === 0 && !tag}>
                <option value="">Any tag</option>
                {(tag && !tags.includes(tag) ? [...tags, tag] : tags).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 md:min-h-9">
            <p className="text-sm text-muted-foreground" role="status">
              {filtered && !nothingFound
                ? `Found ${[filtered.folderMatches > 0 ? plural(filtered.folderMatches, 'folder') : '', filtered.documentMatches > 0 || filtered.folderMatches === 0 ? plural(filtered.documentMatches, 'document') : ''].filter(Boolean).join(' and ')}`
                : ''}
            </p>
            {filtering ? (
              <Button variant="ghost" size="sm" onClick={() => setParams({ q: null, expiry: null, tag: null })}>
                <FilterX aria-hidden /> Clear search and filters
              </Button>
            ) : folderIds.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => setExpanded(folderIds, !allOpen)}>
                {allOpen ? <ChevronsDownUp aria-hidden /> : <ChevronsUpDown aria-hidden />} {allOpen ? 'Close all folders' : 'Open all folders'}
              </Button>
            ) : null}
          </div>

          {nothingFound ? (
            <EmptyState icon={SearchX} title="No matches">
              Nothing here matches. Try different words or clear the filters.
            </EmptyState>
          ) : (
            <TreeContext
              value={{
                isOpen,
                toggle,
                addingIn,
                startAdding: (id) => {
                  setExpanded([id], true);
                  onAddingChange(id);
                },
                stopAdding: () => {
                  onAddingChange(null);
                  // Put focus back on the folder, not at the top of the page.
                  listRef.current?.querySelector<HTMLElement>(`[data-tree-item="folder"][data-id="${CSS.escape(addingIn ?? '')}"]`)?.focus();
                },
                onCreated: (folder) => {
                  onAddingChange(null);
                  setJustAdded(folder.id);
                  // A search would hide the new folder, so end it.
                  if (filtering) setParams({ q: null, expiry: null, tag: null });
                },
                justAdded,
                clearJustAdded: () => setJustAdded(null),
                onFolderAction: (action, folder) => setDialog({ action, folder }),
                onOpenDocument: (d) => setParams({ doc: d.id }, true),
                onMoveDocument: setMoving,
                onTrashDocument: setTrashing,
              }}
            >
              <div ref={listRef} onKeyDown={onKeyDown}>
                <TreeColumns />
                <TreeLevel
                  parent={root}
                  nodes={shown.children}
                  documents={shown.documents}
                  level={1}
                  depth={depthOf(folders.data, rootId) + 1}
                  label={`Inside ${root.name}`}
                />
              </div>
            </TreeContext>
          )}
        </>
      )}

      <PreviewDialog document={openDoc} onClose={() => setParams({ doc: null })} />
      <TrashDialog document={trashing} onClose={() => setTrashing(null)} />
      <MoveDocumentDialog document={moving} onClose={() => setMoving(null)} />
      <FolderDialogs dialog={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}
