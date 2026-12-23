'use client';

import { useState } from 'react';
import { FolderOpen, FolderPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { childrenOf } from '../folders';
import { useFolders } from '../hooks';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { FolderCards } from './folder-cards';
import { FolderFormDialog } from './folder-form-dialog';
import { UploadDialog } from './upload-dialog';

export function FolderGrid() {
  const folders = useFolders();
  const [creating, setCreating] = useState(false);
  const roots = childrenOf(folders.data ?? [], null);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Folders</h1>
          <p className="text-sm text-muted-foreground">Open a folder to see its documents and subfolders.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setCreating(true)}>
            <FolderPlus aria-hidden /> New folder
          </Button>
          <UploadDialog />
        </div>
      </div>
      {folders.isError ? (
        <ErrorState title="We could not load your folders" onRetry={() => void folders.refetch()}>
          Check your connection and try again.
        </ErrorState>
      ) : folders.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading folders">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : roots.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No folders yet"
          action={
            <Button onClick={() => setCreating(true)}>
              <FolderPlus aria-hidden /> New folder
            </Button>
          }
        >
          Folders group related documents, like medical records or vehicle papers.
        </EmptyState>
      ) : (
        <FolderCards folders={roots} all={folders.data} label="Folders" />
      )}
      <FolderFormDialog mode="create" open={creating} onOpenChange={setCreating} />
    </div>
  );
}
