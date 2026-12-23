'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, FileText, FolderInput, FolderPlus, MoreHorizontal, Pencil, SearchX, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useDocumentTitle } from '@/lib/use-document-title';
import { CATEGORY_META, CategoryIcon } from '../categories';
import { canHaveSubfolder, pathTo } from '../folders';
import { useFolders } from '../hooks';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { FolderDialogs, type FolderDialog } from './folder-dialogs';
import { ListSkeleton } from './list-skeleton';
import { UploadDialog } from './upload-dialog';
import { VaultTree } from './vault-tree';

export function FolderView({ folderId }: { folderId: string }) {
  const [addingIn, setAddingIn] = useState<string | null>(null);
  const [dialog, setDialog] = useState<FolderDialog | null>(null);

  const folders = useFolders();
  const all = folders.data;
  const folder = all?.find((f) => f.id === folderId);
  const path = all ? pathTo(all, folderId) : [];
  const canAdd = all !== undefined && folder !== undefined && canHaveSubfolder(all, folderId);
  useDocumentTitle(folder?.name);

  if (folders.isError) {
    return (
      <ErrorState title="We could not load this folder" onRetry={() => void folders.refetch()}>
        Check your connection and try again.
      </ErrorState>
    );
  }
  if (all && !folder) {
    return (
      <EmptyState icon={SearchX} title="Folder not found" action={<Button asChild variant="outline"><Link href="/folders">Back to folders</Link></Button>}>
        It may have been removed, or the link is wrong.
      </EmptyState>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          <li>
            <Link href="/folders" className="rounded-sm hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
              Folders
            </Link>
          </li>
          {path.map((p, i) => {
            const last = i === path.length - 1;
            return (
              <li key={p.id} className="flex items-center gap-1">
                <ChevronRight className="size-4" aria-hidden />
                {last ? (
                  <span aria-current="page" className="font-medium text-foreground wrap-anywhere">
                    {p.name}
                  </span>
                ) : (
                  <Link href={`/folders/${p.id}`} className="rounded-sm hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
                    {p.name}
                  </Link>
                )}
              </li>
            );
          })}
          {path.length === 0 ? (
            <li className="flex items-center gap-1">
              <ChevronRight className="size-4" aria-hidden /> …
            </li>
          ) : null}
        </ol>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {folder ? <CategoryIcon category={folder.category} /> : null}
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold wrap-anywhere">{folder?.name ?? 'Folder'}</h1>
            {folder ? <p className="text-sm text-muted-foreground">{CATEGORY_META[folder.category].label} folder</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canAdd ? (
            <Button variant="outline" onClick={() => setAddingIn(folderId)}>
              <FolderPlus aria-hidden /> New subfolder
            </Button>
          ) : null}
          <UploadDialog defaultFolderId={folderId} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Folder actions" disabled={!folder}>
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => folder && setDialog({ action: 'rename', folder })}>
                <Pencil aria-hidden /> Rename folder
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => folder && setDialog({ action: 'move', folder })}>
                <FolderInput aria-hidden /> Move folder
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => folder && setDialog({ action: 'delete', folder })}>
                <Trash2 aria-hidden /> Move to trash
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {folder ? (
        <VaultTree
          root={folder}
          addingIn={addingIn}
          onAddingChange={setAddingIn}
          empty={
            <EmptyState
              icon={FileText}
              title="This folder is empty"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <UploadDialog defaultFolderId={folderId} />
                  {canAdd ? (
                    <Button variant="outline" onClick={() => setAddingIn(folderId)}>
                      <FolderPlus aria-hidden /> New subfolder
                    </Button>
                  ) : null}
                </div>
              }
            >
              Upload a document to keep it safe, or add a subfolder to sort things first.
            </EmptyState>
          }
        />
      ) : (
        <ListSkeleton label="Loading folder" />
      )}
      <FolderDialogs dialog={dialog} onClose={() => setDialog(null)} leaveTo={folder?.parentId ? `/folders/${folder.parentId}` : '/folders'} />
    </div>
  );
}
