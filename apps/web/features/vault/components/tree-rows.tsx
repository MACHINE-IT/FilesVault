'use client';

import { createContext, use, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Eye, Folder, FolderInput, FolderOpen, FolderPlus, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { folderNameSchema, MAX_FOLDER_DEPTH, MAX_FOLDER_NAME_LENGTH } from '@filesvault/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { formatBytes, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CATEGORY_META } from '../categories';
import { errorText, useCreateFolder } from '../hooks';
import type { TreeNode } from '../tree';
import type { VaultDocument, VaultFolder } from '../types';
import { ExpiryBadge } from './expiry-badge';
import { FileIcon } from './file-icon';

export type FolderAction = 'rename' | 'move' | 'delete';

interface TreeActions {
  isOpen: (folderId: string) => boolean;
  toggle: (folderId: string, open: boolean) => void;
  /** The folder a new subfolder is being named in, if any. */
  addingIn: string | null;
  startAdding: (folderId: string) => void;
  stopAdding: () => void;
  onCreated: (folder: VaultFolder) => void;
  /** Highlighted until focus leaves it, so it is easy to spot where the new folder went. */
  justAdded: string | null;
  clearJustAdded: () => void;
  onFolderAction: (action: FolderAction, folder: VaultFolder) => void;
  onOpenDocument: (doc: VaultDocument) => void;
  onMoveDocument: (doc: VaultDocument) => void;
  onTrashDocument: (doc: VaultDocument) => void;
}

export const TreeContext = createContext<TreeActions | null>(null);

function useTree(): TreeActions {
  const value = use(TreeContext);
  if (!value) throw new Error('Tree rows must be inside TreeContext');
  return value;
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** From this level on, phones stop indenting so that names keep enough room. */
const PHONE_INDENT_LEVELS = 4;

const NAME_CLASS = 'rounded-sm text-left font-medium wrap-anywhere outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50';
const ROW_CLASS = 'flex items-center gap-1 rounded-md py-1 transition-colors hover:bg-muted/50 motion-reduce:transition-none md:gap-2';

export function TreeColumns() {
  return (
    <div className="hidden items-center gap-2 border-b py-2 text-sm font-medium text-muted-foreground lg:flex" aria-hidden>
      <span className="flex-1 pl-11">Name</span>
      <span className="w-60">Expiry</span>
      <span className="hidden w-20 xl:block">Size</span>
      <span className="hidden w-28 xl:block">Added</span>
      <span className="w-20" />
    </div>
  );
}

interface LevelProps {
  /** The folder these rows are in. */
  parent: { id: string; name: string };
  nodes: TreeNode[];
  documents: VaultDocument[];
  /** 1 for the first level on the page. */
  level: number;
  /** Real depth in the vault of the folders listed here, from 1. */
  depth: number;
  label: string;
}

/** One level of the thread: folders in the order they were added, the name field for a new one, then documents. */
export function TreeLevel({ parent, nodes, documents, level, depth, label }: LevelProps) {
  const { addingIn } = useTree();
  return (
    <ul
      aria-label={label}
      className={cn(level > 1 && 'border-l border-input', level > 1 && (level > PHONE_INDENT_LEVELS ? 'max-md:border-l-0' : 'max-md:ml-3 max-md:pl-0.5'), level > 1 && 'md:ml-4.5 md:pl-2')}
    >
      {nodes.map((node) => (
        <FolderRow key={node.folder.id} node={node} level={level} depth={depth} parentName={parent.name} />
      ))}
      {addingIn === parent.id ? <NewFolderRow parent={parent} /> : null}
      {documents.map((doc) => (
        <DocumentRow key={doc.id} doc={doc} level={level} />
      ))}
    </ul>
  );
}

function FolderRow({ node, level, depth, parentName }: { node: TreeNode; level: number; depth: number; parentName: string }) {
  const tree = useTree();
  const { folder, children, documents, totalDocuments } = node;
  const adding = tree.addingIn === folder.id;
  const hasContents = children.length > 0 || documents.length > 0;
  const open = adding || (hasContents && tree.isOpen(folder.id));
  const full = depth >= MAX_FOLDER_DEPTH;
  const SubfolderIcon = open ? FolderOpen : Folder;
  const summary = [
    folder.subfolderCount > 0 ? count(folder.subfolderCount, 'subfolder') : '',
    totalDocuments > 0 ? count(totalDocuments, 'document') : '',
  ].filter(Boolean);

  function addSubfolder() {
    if (full) toast(`Folders can go ${MAX_FOLDER_DEPTH} levels deep. Add the new folder higher up.`);
    else tree.startAdding(folder.id);
  }

  return (
    <li>
      <div className={cn(ROW_CLASS, tree.justAdded === folder.id && 'bg-accent')} onBlur={tree.justAdded === folder.id ? tree.clearJustAdded : undefined}>
        {hasContents ? (
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={open}
            aria-label={`Contents of ${folder.name}`}
            title={open ? 'Hide contents' : 'Show contents'}
            onClick={() => tree.toggle(folder.id, !open)}
          >
            <ChevronRight className={cn('transition-transform motion-reduce:transition-none', open && 'rotate-90')} aria-hidden />
          </Button>
        ) : (
          <span className="size-11 shrink-0 md:size-9" aria-hidden />
        )}
        <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-lg max-sm:hidden', CATEGORY_META[folder.category].accent)}>
          <SubfolderIcon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 py-1 pl-1">
          <Link
            href={`/folders/${folder.id}`}
            className={NAME_CLASS}
            data-tree-item="folder"
            data-id={folder.id}
            data-open={hasContents ? open : undefined}
          >
            {folder.name}
          </Link>
          <p className="text-xs text-muted-foreground md:text-sm">
            {summary.length > 0 ? summary.join(' · ') : 'Empty'}
            {level > PHONE_INDENT_LEVELS ? <span className="md:hidden"> · inside {parentName}</span> : null}
          </p>
        </div>
        <div className="flex shrink-0 justify-end md:w-20">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`New subfolder in ${folder.name}`}
            title="New subfolder"
            aria-disabled={full || undefined}
            className={cn('text-muted-foreground', full && 'opacity-50')}
            onClick={addSubfolder}
          >
            <FolderPlus aria-hidden />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Actions for ${folder.name}`} title="More actions">
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/folders/${folder.id}`}>
                  <FolderOpen aria-hidden /> Open folder
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => tree.onFolderAction('rename', folder)}>
                <Pencil aria-hidden /> Rename folder
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => tree.onFolderAction('move', folder)}>
                <FolderInput aria-hidden /> Move folder
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => tree.onFolderAction('delete', folder)}>
                <Trash2 aria-hidden /> Move to trash
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {open ? <TreeLevel parent={folder} nodes={children} documents={documents} level={level + 1} depth={depth + 1} label={`Inside ${folder.name}`} /> : null}
    </li>
  );
}

function DocumentRow({ doc, level }: { doc: VaultDocument; level: number }) {
  const tree = useTree();
  return (
    <li className={ROW_CLASS}>
      {/* On phones the file icon takes the arrow's place, which leaves more room for the name. */}
      <span className="flex w-11 shrink-0 justify-center md:w-18 md:justify-end md:pr-1.5" aria-hidden>
        <FileIcon mimeType={doc.mimeType} />
      </span>
      <div className="min-w-0 flex-1 py-1 pl-1">
        <button type="button" onClick={() => tree.onOpenDocument(doc)} className={NAME_CLASS} data-tree-item="document" data-id={doc.id} data-level={level}>
          {doc.title}
        </button>
        {doc.tags.length > 0 ? (
          <ul className="mt-1 flex flex-wrap gap-1" aria-label="Tags">
            {doc.tags.slice(0, 3).map((tag) => (
              <li key={tag}>
                <Badge variant="outline" className="max-w-32">
                  <span className="truncate">{tag}</span>
                </Badge>
              </li>
            ))}
            {doc.tags.length > 3 ? (
              <li>
                <Badge variant="outline">+{doc.tags.length - 3}</Badge>
              </li>
            ) : null}
          </ul>
        ) : null}
        {doc.expiresAt ? (
          <div className="mt-1 lg:hidden">
            <ExpiryBadge expiresAt={doc.expiresAt} />
          </div>
        ) : null}
      </div>
      <div className="hidden w-60 shrink-0 lg:block">
        <ExpiryBadge expiresAt={doc.expiresAt} />
      </div>
      <span className="hidden w-20 shrink-0 text-sm text-muted-foreground xl:block">{formatBytes(doc.sizeBytes)}</span>
      <span className="hidden w-28 shrink-0 text-sm text-muted-foreground xl:block">{formatDate(doc.createdAt)}</span>
      <div className="flex shrink-0 justify-end md:w-20">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Actions for ${doc.title}`} title="More actions">
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => tree.onOpenDocument(doc)}>
              <Eye aria-hidden /> View details
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => tree.onMoveDocument(doc)}>
              <FolderInput aria-hidden /> Move to folder
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => tree.onTrashDocument(doc)}>
              <Trash2 aria-hidden /> Move to trash
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

/** Names a new folder right where it will appear. Enter creates it, Escape cancels. */
function NewFolderRow({ parent }: { parent: { id: string; name: string } }) {
  const tree = useTree();
  const create = useCreateFolder();
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  // The person may start the next folder just before this one finishes saving. Then this form is gone,
  // and it must not take the focus back from the new one.
  const onScreen = useRef(false);
  useLayoutEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  function submit() {
    if (create.isPending) return;
    const parsed = folderNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the folder name.');
      return;
    }
    create.mutate(
      { name: parsed.data, parentId: parent.id },
      { onSuccess: (folder) => onScreen.current && tree.onCreated(folder), onError: (err) => setError(errorText(err, 'Could not create the folder. Try again in a moment.')) },
    );
  }

  return (
    <li className="py-1 pl-2">
      <form
        className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-2"
        noValidate
        aria-label={`New subfolder in ${parent.name}`}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !create.isPending) tree.stopAdding();
        }}
      >
        <FolderPlus className="size-5 shrink-0 text-muted-foreground max-sm:hidden" aria-hidden />
        <Input
          autoFocus
          aria-label={`Name of the new folder in ${parent.name}`}
          placeholder={`New folder in ${parent.name}`}
          className="min-w-40 flex-1"
          autoComplete="off"
          value={name}
          maxLength={MAX_FOLDER_NAME_LENGTH}
          readOnly={create.isPending}
          aria-invalid={!!error}
          aria-describedby={error ? 'new-folder-error' : undefined}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
        <div className="flex gap-2">
          <Button type="submit" loading={create.isPending}>
            Create
          </Button>
          <Button type="button" variant="outline" onClick={tree.stopAdding} disabled={create.isPending}>
            Cancel
          </Button>
        </div>
        {error ? (
          <p id="new-folder-error" role="alert" className="w-full text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </form>
    </li>
  );
}
