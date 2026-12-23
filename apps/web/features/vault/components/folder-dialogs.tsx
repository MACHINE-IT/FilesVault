'use client';

import type { VaultFolder } from '../types';
import { DeleteFolderDialog } from './delete-folder-dialog';
import { FolderFormDialog } from './folder-form-dialog';
import { MoveFolderDialog } from './move-folder-dialog';
import type { FolderAction } from './tree-rows';

export interface FolderDialog {
  action: FolderAction;
  folder: VaultFolder;
}

interface Props {
  dialog: FolderDialog | null;
  onClose: () => void;
  /** Where to go after deleting, for the page of the folder itself. */
  leaveTo?: string;
}

/** Rename, move and delete, shared by a row in the tree and the page of a folder. */
export function FolderDialogs({ dialog, onClose, leaveTo }: Props) {
  const folder = (action: FolderAction) => (dialog?.action === action ? dialog.folder : null);
  return (
    <>
      <FolderFormDialog mode="rename" folder={folder('rename')} open={folder('rename') !== null} onOpenChange={(open) => !open && onClose()} />
      <MoveFolderDialog folder={folder('move')} onClose={onClose} />
      <DeleteFolderDialog folder={folder('delete')} onClose={onClose} leaveTo={leaveTo} />
    </>
  );
}
