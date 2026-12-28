'use client';

import { TRASH_RETENTION_DAYS } from '@filesvault/shared';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { subtreeIds } from '../folders';
import { useDeleteFolder, useFolders } from '../hooks';
import type { VaultFolder } from '../types';

export function DeleteFolderDialog({ folder, onClose, leaveTo }: { folder: VaultFolder | null; onClose: () => void; leaveTo?: string }) {
  const folders = useFolders();
  const remove = useDeleteFolder();

  const ids = new Set(folder ? subtreeIds(folders.data ?? [], folder.id) : []);
  const documents = (folders.data ?? []).filter((f) => ids.has(f.id)).reduce((sum, f) => sum + f.documentCount, 0);
  const subfolders = ids.size - 1;
  const inside = [
    subfolders > 0 ? (subfolders === 1 ? '1 subfolder' : `${subfolders} subfolders`) : '',
    documents > 0 ? (documents === 1 ? '1 document' : `${documents} documents`) : '',
  ].filter(Boolean);

  return (
    <AlertDialog open={folder !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Move the folder &lsquo;{folder?.name}&rsquo; to trash</AlertDialogTitle>
          <AlertDialogDescription>
            {inside.length > 0 ? `The ${inside.join(' and ')} inside ${subfolders + documents === 1 ? 'goes' : 'go'} with it. ` : 'It is empty. '}
            You can restore it, with everything in the same place, for {TRASH_RETENTION_DAYS} days.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => folder && remove.mutate({ id: folder.id, name: folder.name, leaveTo })}>
            Move to trash
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
