'use client';

import { useState } from 'react';
import { ChevronRight, RotateCcw, Trash2 } from 'lucide-react';
import { TRASH_RETENTION_DAYS } from '@filesvault/shared';
import { useReauth } from '@/components/reauth-provider';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { daysUntil, formatDate, relativeDays } from '@/lib/format';
import { cn } from '@/lib/utils';
import { trashPurgeDate } from '../api';
import { CategoryIcon } from '../categories';
import { usePurgeDocument, usePurgeFolder, useRestoreDocument, useRestoreFolder, useTrash } from '../hooks';
import type { TrashFolder, TrashItem } from '../types';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { FileIcon } from './file-icon';
import { ListSkeleton } from './list-skeleton';

type Target = { kind: 'folder'; item: TrashFolder } | { kind: 'document'; item: TrashItem };

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

function PurgeDate({ trashedAt }: { trashedAt: string }) {
  const purgeAt = trashPurgeDate(trashedAt);
  return (
    <p className="text-xs text-muted-foreground">
      Deleted for good on {formatDate(purgeAt)} ({relativeDays(daysUntil(purgeAt))})
    </p>
  );
}

function RowActions({ name, busy, onRestore, onDelete }: { name: string; busy: boolean; onRestore: () => void; onDelete: () => void }) {
  return (
    <div className="flex shrink-0 gap-2 max-sm:w-full max-sm:pl-11">
      <Button variant="outline" size="sm" onClick={onRestore} disabled={busy} aria-label={`Restore ${name}`}>
        <RotateCcw aria-hidden /> Restore
      </Button>
      <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={onDelete} aria-label={`Delete ${name} permanently`}>
        <Trash2 aria-hidden /> Delete
      </Button>
    </div>
  );
}

export function TrashView() {
  const trash = useTrash();
  const restoreDocument = useRestoreDocument();
  const restoreFolder = useRestoreFolder();
  const purgeDocument = usePurgeDocument();
  const purgeFolder = usePurgeFolder();
  const [deleting, setDeleting] = useState<Target | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const reauth = useReauth();
  const busy = restoreDocument.isPending || restoreFolder.isPending;

  function documentRow(doc: TrashItem, nested: boolean) {
    return (
      <li key={doc.id} className="flex flex-wrap items-center gap-3 py-3">
        <span className="flex w-8 shrink-0 justify-center">
          <FileIcon mimeType={doc.mimeType} />
        </span>
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="text-sm font-medium wrap-anywhere">{doc.title}</p>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="wrap-anywhere">From {doc.folderName}</span>
            {doc.folderDeleted && !nested ? <Badge variant="warning">Restoring brings its folder back</Badge> : null}
          </p>
          {nested ? null : <PurgeDate trashedAt={doc.trashedAt ?? doc.createdAt} />}
        </div>
        <RowActions
          name={doc.title}
          busy={busy}
          onRestore={() => restoreDocument.mutate({ id: doc.id, title: doc.title })}
          onDelete={() => setDeleting({ kind: 'document', item: doc })}
        />
      </li>
    );
  }

  function folderRow(folder: TrashFolder) {
    const isOpen = open[folder.id] ?? false;
    const summary = [folder.subfolderCount > 0 ? plural(folder.subfolderCount, 'subfolder') : '', folder.documents.length > 0 ? plural(folder.documents.length, 'document') : ''].filter(Boolean);
    return (
      <li key={folder.id} className="py-3">
        <div className="flex flex-wrap items-center gap-3">
          <CategoryIcon category={folder.category} className="size-8" />
          <div className="grid min-w-0 flex-1 gap-1">
            <p className="text-sm font-medium wrap-anywhere">{folder.name}</p>
            <p className="text-xs wrap-anywhere text-muted-foreground">
              Folder{folder.parentName ? ` from ${folder.parentName}` : ''} · {summary.length > 0 ? summary.join(' · ') : 'empty'}
            </p>
            <PurgeDate trashedAt={folder.trashedAt} />
          </div>
          <RowActions
            name={`folder ${folder.name}`}
            busy={busy}
            onRestore={() => restoreFolder.mutate({ id: folder.id, name: folder.name })}
            onDelete={() => setDeleting({ kind: 'folder', item: folder })}
          />
        </div>
        {folder.documents.length > 0 ? (
          <div className="pl-8">
            <Button variant="ghost" size="sm" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [folder.id]: !isOpen })}>
              <ChevronRight className={cn('transition-transform motion-reduce:transition-none', isOpen && 'rotate-90')} aria-hidden />
              {isOpen ? 'Hide' : 'Show'} {plural(folder.documents.length, 'document')}
            </Button>
            {isOpen ? (
              <ul className="ml-4 divide-y border-l pl-3" aria-label={`Documents deleted with ${folder.name}`}>
                {folder.documents.map((doc) => documentRow(doc, true))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </li>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Trash</h1>
        <p className="text-sm text-muted-foreground">Folders and documents are deleted for good {TRASH_RETENTION_DAYS} days after you move them here.</p>
      </div>

      {trash.isError ? (
        <ErrorState title="We could not load your trash" onRetry={() => void trash.refetch()}>
          Check your connection and try again.
        </ErrorState>
      ) : trash.isPending ? (
        <ListSkeleton label="Loading trash" />
      ) : trash.data.folders.length + trash.data.documents.length === 0 ? (
        <EmptyState icon={Trash2} title="Trash is empty">
          Folders and documents you move to trash show up here, so you can restore them if you change your mind.
        </EmptyState>
      ) : (
        <>
          {trash.data.folders.length > 0 ? (
            <section aria-labelledby="trash-folders" className="grid grid-cols-1 gap-2">
              <h2 id="trash-folders" className="text-lg font-medium">
                Folders
              </h2>
              <ul className="divide-y border-y">{trash.data.folders.map(folderRow)}</ul>
            </section>
          ) : null}
          {trash.data.documents.length > 0 ? (
            <section aria-labelledby="trash-documents" className="grid grid-cols-1 gap-2">
              <h2 id="trash-documents" className="text-lg font-medium">
                Documents
              </h2>
              <ul className="divide-y border-y">{trash.data.documents.map((doc) => documentRow(doc, false))}</ul>
            </section>
          ) : null}
        </>
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(next) => !next && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &lsquo;{deleting?.kind === 'folder' ? deleting.item.name : deleting?.item.title}&rsquo; permanently</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.kind === 'folder'
                ? `This removes the folder, its subfolders and ${deleting.item.purgeCount === 0 ? 'no documents' : `${plural(deleting.item.purgeCount, 'document')} from it, with their earlier versions`}. You cannot undo this.`
                : 'This removes the file and its earlier versions. You cannot undo this.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep in trash</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const target = deleting;
                if (!target) return;
                // Deleting for good is a sensitive action: ask for the password first.
                void reauth.confirm(`Deleting a ${target.kind} for good cannot be undone`).then((ok) => {
                  if (!ok) return;
                  if (target.kind === 'folder') purgeFolder.mutate({ id: target.item.id, name: target.item.name });
                  else purgeDocument.mutate({ id: target.item.id, title: target.item.title });
                });
              }}
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
