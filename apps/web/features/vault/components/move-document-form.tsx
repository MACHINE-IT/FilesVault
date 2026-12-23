'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CATEGORY_META, METADATA_LABELS } from '../categories';
import { droppedMetadataKeys, flattenTree } from '../folders';
import { useFolders, useMoveDocument } from '../hooks';
import type { VaultDocument } from '../types';

export function MoveDocumentForm({ document: doc, onDone }: { document: VaultDocument; onDone: () => void }) {
  const folders = useFolders();
  const move = useMoveDocument();
  const [target, setTarget] = useState('');
  const options = flattenTree(folders.data ?? []);
  const targetFolder = folders.data?.find((f) => f.id === target);
  const dropped = targetFolder ? droppedMetadataKeys(doc.metadata, targetFolder.category) : [];

  return (
    <form
      className="grid grid-cols-1 gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (target) move.mutate({ id: doc.id, title: doc.title, folderId: target }, { onSuccess: onDone });
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="move-target">Move to</Label>
        <Select id="move-target" value={target} onChange={(e) => setTarget(e.target.value)} disabled={folders.isPending}>
          <option value="">Choose a folder</option>
          {options.map(({ folder, depth }) => (
            <option key={folder.id} value={folder.id} disabled={folder.id === doc.folderId}>
              {'\u2014 '.repeat(depth)}
              {folder.name}
              {folder.id === doc.folderId ? ' (current folder)' : ` (${CATEGORY_META[folder.category].label})`}
            </option>
          ))}
        </Select>
      </div>
      {dropped.length > 0 ? (
        <Alert variant="warning">
          <AlertDescription>
            {targetFolder ? CATEGORY_META[targetFolder.category].label : 'That'} folders do not use {dropped.map((k) => METADATA_LABELS[k] ?? k).join(', ')}, so{' '}
            {dropped.length === 1 ? 'it' : 'they'} will be removed from this document.
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={move.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={move.isPending} disabled={!target}>
          Move document
        </Button>
      </div>
    </form>
  );
}

export function MoveDocumentDialog({ document: doc, onClose }: { document: VaultDocument | null; onClose: () => void }) {
  return (
    <Dialog open={doc !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Move &lsquo;{doc?.title}&rsquo;</DialogTitle>
          <DialogDescription>Pick the folder it belongs in.</DialogDescription>
        </DialogHeader>
        {doc ? <MoveDocumentForm key={doc.id} document={doc} onDone={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}
