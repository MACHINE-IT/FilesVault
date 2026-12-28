'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { MAX_FOLDER_NAME_LENGTH, FOLDER_CATEGORIES, folderNameSchema, type FolderCategory } from '@filesvault/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { CATEGORY_META } from '../categories';
import { errorText, useCreateFolder, useRenameFolder } from '../hooks';
import type { VaultFolder } from '../types';

/** `create` is for a top-level folder, which needs a type. Subfolders are named in place, in the tree. */
type Props =
  | { mode: 'create'; open: boolean; onOpenChange: (open: boolean) => void }
  | { mode: 'rename'; folder: VaultFolder | null; open: boolean; onOpenChange: (open: boolean) => void };

export function FolderFormDialog(props: Props) {
  // Remount the form each time the dialog opens so it never shows stale input.
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">{props.open ? <FolderForm {...props} /> : null}</DialogContent>
    </Dialog>
  );
}

function FolderForm(props: Props) {
  const folder = props.mode === 'rename' ? props.folder : null;
  const [name, setName] = useState(folder?.name ?? '');
  const [category, setCategory] = useState<FolderCategory>('custom');
  const [error, setError] = useState('');
  const create = useCreateFolder();
  const rename = useRenameFolder();
  const pending = create.isPending || rename.isPending;

  function submit() {
    const parsed = folderNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the folder name.');
      document.getElementById('folder-name')?.focus();
      return;
    }
    const done = {
      onSuccess: () => props.onOpenChange(false),
      onError: (err: unknown) => setError(errorText(err, `Could not ${folder ? 'rename' : 'create'} the folder. Try again in a moment.`)),
    };
    if (folder) rename.mutate({ id: folder.id, name: parsed.data }, done);
    else {
      create.mutate(
        { name: parsed.data, parentId: null, category },
        {
          ...done,
          onSuccess: (created) => {
            toast.success(`Created "${created.name}"`);
            props.onOpenChange(false);
          },
        },
      );
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{folder ? 'Rename folder' : 'New folder'}</DialogTitle>
        <DialogDescription>{folder ? 'Everything inside stays where it is.' : 'Choose what kind of documents it will hold.'}</DialogDescription>
      </DialogHeader>
      <form
        className="grid grid-cols-1 gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="folder-name">Folder name</Label>
          <Input
            id="folder-name"
            autoFocus
            autoComplete="off"
            value={name}
            maxLength={MAX_FOLDER_NAME_LENGTH}
            aria-invalid={!!error}
            aria-describedby={error ? 'folder-name-error' : undefined}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
          />
          {error ? (
            <p id="folder-name-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        {folder ? null : (
          <div className="grid gap-2">
            <Label htmlFor="folder-category">Type</Label>
            <Select id="folder-category" value={category} onChange={(e) => setCategory(e.target.value as FolderCategory)}>
              {FOLDER_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].label}
                </option>
              ))}
            </Select>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            {folder ? 'Save name' : 'Create folder'}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
