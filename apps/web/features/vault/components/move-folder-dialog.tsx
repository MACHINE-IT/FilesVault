'use client';

import { useState } from 'react';
import { MAX_FOLDER_DEPTH } from '@filesvault/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { CATEGORY_META, METADATA_LABELS } from '../categories';
import { droppedMetadataKeys, flattenTree, moveBlocker } from '../folders';
import { useDocuments, useFolders, useMoveFolder } from '../hooks';
import type { VaultFolder } from '../types';

const TOP_LEVEL = 'top';

const WHY_NOT = {
  current: ' (it is here now)',
  inside: ' (inside this folder)',
  depth: ` (over ${MAX_FOLDER_DEPTH} levels)`,
};

function MoveFolderForm({ folder, onDone }: { folder: VaultFolder; onDone: () => void }) {
  const folders = useFolders();
  const docs = useDocuments({ under: folder.id });
  const move = useMoveFolder();
  const [target, setTarget] = useState('');
  const all = folders.data ?? [];
  const targetId = target === TOP_LEVEL ? null : target;
  const newParent = all.find((f) => f.id === targetId);

  const topBlocked = moveBlocker(all, folder.id, null);
  const changesType = newParent && newParent.category !== folder.category ? CATEGORY_META[newParent.category].label : null;
  const affected = newParent ? (docs.data ?? []).map((d) => droppedMetadataKeys(d.metadata, newParent.category)).filter((keys) => keys.length > 0) : [];
  const lost = [...new Set(affected.flat())].map((k) => METADATA_LABELS[k] ?? k);

  return (
    <form
      className="grid grid-cols-1 gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (target) move.mutate({ id: folder.id, name: folder.name, parentId: targetId }, { onSuccess: onDone });
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="move-folder-target">Move to</Label>
        <Select id="move-folder-target" value={target} onChange={(e) => setTarget(e.target.value)} disabled={folders.isPending || docs.isPending}>
          <option value="">Choose a folder</option>
          <option value={TOP_LEVEL} disabled={topBlocked !== null}>
            Top level, not in any folder{topBlocked ? WHY_NOT[topBlocked] : ''}
          </option>
          {flattenTree(all).map(({ folder: f, depth }) => {
            const blocked = f.id === folder.id ? 'inside' : moveBlocker(all, folder.id, f.id);
            return (
              <option key={f.id} value={f.id} disabled={blocked !== null}>
                {'\u2014 '.repeat(depth)}
                {f.name}
                {f.id === folder.id ? ' (this folder)' : blocked ? WHY_NOT[blocked] : ''}
              </option>
            );
          })}
        </Select>
      </div>
      {changesType ? (
        <Alert variant="warning">
          <AlertDescription>
            &lsquo;{folder.name}&rsquo; and everything in it will become {changesType} folders.
            {lost.length > 0
              ? ` They do not use ${lost.join(', ')}, so ${affected.length === 1 ? 'that detail is removed from 1 document' : `those details are removed from ${affected.length} documents`}. You cannot undo this.`
              : ' No document details are lost.'}
          </AlertDescription>
        </Alert>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={move.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={move.isPending} disabled={!target || move.isPending}>
          Move folder
        </Button>
      </DialogFooter>
    </form>
  );
}

export function MoveFolderDialog({ folder, onClose }: { folder: VaultFolder | null; onClose: () => void }) {
  return (
    <Dialog open={folder !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Move &lsquo;{folder?.name}&rsquo;</DialogTitle>
          <DialogDescription>Its subfolders and documents move with it.</DialogDescription>
        </DialogHeader>
        {folder ? <MoveFolderForm key={folder.id} folder={folder} onDone={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}
