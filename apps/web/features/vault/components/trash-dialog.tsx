'use client';

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { TRASH_RETENTION_DAYS } from '@filesvault/shared';
import { useTrashDocument } from '../hooks';
import type { VaultDocument } from '../types';

export function TrashDialog({ document: doc, onClose }: { document: VaultDocument | null; onClose: () => void }) {
  const trash = useTrashDocument();
  return (
    <AlertDialog open={doc !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Move &lsquo;{doc?.title}&rsquo; to trash</AlertDialogTitle>
          <AlertDialogDescription>
            It stays in trash for {TRASH_RETENTION_DAYS} days, and you can restore it any time before then.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => doc && trash.mutate({ id: doc.id, title: doc.title })}>
            Move to trash
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
