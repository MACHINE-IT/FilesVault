'use client';

import { useId, useRef, useState } from 'react';
import { CheckCircle2, FileText, RotateCcw, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { ALLOWED_MIME_TYPES, MAX_FILE_BYTES } from '@filesvault/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { dateInputToIso, formatBytes } from '@/lib/format';
import { ApiError, uploadDocument } from '../api';
import { flattenTree } from '../folders';
import { useFolders, useInvalidateAfterUpload, useSummary } from '../hooks';
import type { VaultFolder } from '../types';
import { FileName } from './file-name';
import { cleanMetadata, MetadataFields } from './metadata-fields';

type Status = 'queued' | 'uploading' | 'done' | 'error';
type Outcome = 'done' | 'failed' | 'cancelled';
interface Item {
  id: number;
  file: File;
  title: string;
  status: Status;
  progress: number;
  error?: string;
}

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.docx';
const MAX_MB = MAX_FILE_BYTES / 1024 / 1024;

/** Why this file can never be uploaded, if so. */
function rejection(file: File): string | undefined {
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) return 'Unsupported type. Use PDF, JPG, PNG or DOCX.';
  if (file.size > MAX_FILE_BYTES) return `Larger than ${MAX_MB} MB.`;
  return undefined;
}

const canSend = (item: Item) => (item.status === 'queued' || item.status === 'error') && !rejection(item.file);

const documents = (n: number) => (n === 1 ? '1 document' : `${n} documents`);

/** The toast must match what actually happened. */
function report(outcomes: Outcome[]) {
  const done = outcomes.filter((o) => o === 'done').length;
  const failed = outcomes.filter((o) => o === 'failed').length;
  if (failed > 0 && done > 0) toast.warning(`${documents(done)} uploaded, ${failed} failed`);
  else if (failed > 0) toast.error(failed === 1 ? 'Upload failed' : `All ${failed} uploads failed`);
  else if (done > 0) toast.success(`${documents(done)} uploaded`);
  else if (outcomes.length > 0) toast('Upload cancelled');
}

export function UploadDialog({ defaultFolderId, trigger }: { defaultFolderId?: string; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [chosenFolderId, setChosenFolderId] = useState('');
  const [folderError, setFolderError] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [metadata, setMetadata] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const controllers = useRef(new Map<number, AbortController>());
  // Read by the upload loop, which works from a snapshot of the list taken when it started.
  const removed = useRef(new Set<number>());
  const fileInput = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const folders = useFolders();
  const invalidate = useInvalidateAfterUpload();
  const summary = useSummary();

  // Opened from inside a folder: the destination is fixed, so there is nothing to choose.
  const folderId = defaultFolderId ?? chosenFolderId;
  const folder: VaultFolder | undefined = folders.data?.find((f) => f.id === folderId);

  const patch = (id: number, change: Partial<Item>) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...change } : i)));

  function addFiles(list: FileList | null) {
    if (!list) return;
    const added: Item[] = Array.from(list).map((file) => {
      const error = rejection(file);
      const title = file.name.replace(/\.[^.]+$/, '').slice(0, 120);
      return { id: nextId.current++, file, title, status: error ? 'error' : 'queued', progress: 0, error };
    });
    setItems((cur) => [...cur, ...added]);
  }

  async function uploadOne(item: Item, target: VaultFolder): Promise<Outcome> {
    const controller = new AbortController();
    controllers.current.set(item.id, controller);
    patch(item.id, { status: 'uploading', progress: 0, error: undefined });
    try {
      await uploadDocument(
        {
          file: item.file,
          folderId: target.id,
          title: item.title.trim() || item.file.name,
          expiresAt: dateInputToIso(expiresAt),
          metadata: cleanMetadata(target.category, metadata),
        },
        { onProgress: (p) => patch(item.id, { progress: p }), signal: controller.signal },
      );
      patch(item.id, { status: 'done', progress: 100 });
      return 'done';
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ABORTED') return 'cancelled';
      patch(item.id, { status: 'error', error: err instanceof ApiError ? err.message : 'Upload failed. Check your connection and retry.' });
      return 'failed';
    } finally {
      controllers.current.delete(item.id);
    }
  }

  async function runUploads(todo: Item[]) {
    if (!folder) {
      setFolderError('Choose a folder for these files.');
      document.getElementById('upload-folder')?.focus();
      return;
    }
    setBusy(true);
    const outcomes: Outcome[] = [];
    for (const item of todo) {
      outcomes.push(removed.current.has(item.id) ? 'cancelled' : await uploadOne(item, folder));
    }
    setBusy(false);
    await invalidate();
    report(outcomes);
  }

  function remove(item: Item) {
    removed.current.add(item.id);
    controllers.current.get(item.id)?.abort();
    setItems((cur) => cur.filter((i) => i.id !== item.id));
  }

  function onOpenChange(next: boolean) {
    if (!next && busy) return; // keep the dialog open while uploads run; each file can be cancelled
    setOpen(next);
    if (!next) {
      setItems([]);
      setChosenFolderId('');
      setFolderError('');
      setExpiresAt('');
      setMetadata({});
      removed.current.clear();
    }
  }

  const sendable = items.filter(canSend);
  // Early warning only: the server checks the quota again when each file arrives.
  const needed = sendable.reduce((sum, i) => sum + i.file.size, 0);
  const free = summary.data ? summary.data.quotaBytes - summary.data.storageUsedBytes : Infinity;
  const overQuota = needed > free;
  const allDone = items.length > 0 && items.every((i) => i.status === 'done');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Upload aria-hidden /> Upload document
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{defaultFolderId ? `Upload to ${folder?.name ?? 'this folder'}` : 'Upload documents'}</DialogTitle>
          <DialogDescription>
            PDF, JPG, PNG or DOCX, up to {MAX_MB} MB each. Files are not scanned for malware yet, so only upload files you trust.
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid grid-cols-1 gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void runUploads(sendable);
          }}
        >
          {allDone ? null : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addFiles(e.dataTransfer.files);
              }}
              className={cn('flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center', dragging && 'border-primary bg-primary/5')}
            >
              <Upload className="size-6 text-muted-foreground" aria-hidden />
              <p id={hintId} className="text-sm">Drag files here, or</p>
              <Button type="button" variant="outline" onClick={() => fileInput.current?.click()} aria-describedby={hintId}>
                Choose files
              </Button>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept={ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-label="Choose files to upload"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
          )}

          {items.length > 0 ? (
            <ul className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto p-0.5" aria-label="Files to upload">
              {items.map((item) => (
                <li key={item.id} className="grid grid-cols-1 gap-2 rounded-lg border p-3">
                  <div className="flex items-center gap-2">
                    {item.status === 'done' ? <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden /> : <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                    <FileName name={item.file.name} className="flex-1 text-sm font-medium" />
                    <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(item.file.size)}</span>
                    {item.status === 'error' && !rejection(item.file) && !busy ? (
                      <Button type="button" variant="ghost" size="icon" aria-label={`Retry ${item.file.name}`} onClick={() => void runUploads([item])}>
                        <RotateCcw aria-hidden />
                      </Button>
                    ) : null}
                    {item.status !== 'done' ? (
                      <Button type="button" variant="ghost" size="icon" aria-label={item.status === 'uploading' ? `Cancel upload of ${item.file.name}` : `Remove ${item.file.name}`} onClick={() => remove(item)}>
                        <X aria-hidden />
                      </Button>
                    ) : null}
                  </div>
                  {canSend(item) ? (
                    <Input
                      aria-label={`Title for ${item.file.name}`}
                      placeholder="Title"
                      value={item.title}
                      maxLength={120}
                      autoComplete="off"
                      disabled={busy}
                      onChange={(e) => patch(item.id, { title: e.target.value })}
                    />
                  ) : null}
                  {item.status === 'uploading' ? (
                    <div className="flex items-center gap-2">
                      <Progress value={item.progress} aria-label={`Uploading ${item.file.name}`} />
                      <span className="w-10 text-right text-xs text-muted-foreground">{item.progress}%</span>
                    </div>
                  ) : null}
                  {item.status === 'done' ? <p className="text-xs text-success">Uploaded</p> : null}
                  {item.status === 'error' ? <p className="text-xs text-destructive">{item.error}</p> : null}
                </li>
              ))}
            </ul>
          ) : null}

          {allDone ? null : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {defaultFolderId ? null : (
                <div className="grid content-start gap-2 sm:col-span-2">
                  <Label htmlFor="upload-folder">Folder</Label>
                  <Select
                    id="upload-folder"
                    value={chosenFolderId}
                    disabled={busy}
                    aria-invalid={!!folderError}
                    aria-describedby="upload-folder-error"
                    onChange={(e) => {
                      setChosenFolderId(e.target.value);
                      setFolderError('');
                      setMetadata({});
                    }}
                  >
                    <option value="">Choose a folder</option>
                    {flattenTree(folders.data ?? []).map(({ folder: f, depth }) => (
                      <option key={f.id} value={f.id}>
                        {'\u2014 '.repeat(depth)}
                        {f.name}
                      </option>
                    ))}
                  </Select>
                  {folderError ? (
                    <p id="upload-folder-error" className="text-sm text-destructive">
                      {folderError}
                    </p>
                  ) : null}
                </div>
              )}
              {folder ? <MetadataFields idPrefix="upload" category={folder.category} values={metadata} onChange={setMetadata} disabled={busy} /> : null}
              <div className="grid content-start gap-2">
                <Label htmlFor="upload-expiry">Expiry date (optional)</Label>
                <Input id="upload-expiry" type="date" value={expiresAt} disabled={busy} onChange={(e) => setExpiresAt(e.target.value)} />
              </div>
              {sendable.length > 1 ? (
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  These details apply to all {sendable.length} files. You can change each document later.
                </p>
              ) : null}
            </div>
          )}

          {overQuota ? (
            <Alert variant="warning">
              <AlertDescription>
                These files need {formatBytes(needed)} but only {formatBytes(Math.max(0, free))} is free. Remove a file, or free up space first.
              </AlertDescription>
            </Alert>
          ) : null}

          {items.some((i) => rejection(i.file)) ? (
            <Alert variant="destructive">
              <AlertDescription>Some files cannot be uploaded and will be skipped.</AlertDescription>
            </Alert>
          ) : null}

          <DialogFooter>
            {allDone ? (
              <Button type="button" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
                  Cancel
                </Button>
                <Button type="submit" loading={busy} disabled={busy || sendable.length === 0 || overQuota || (!!defaultFolderId && !folder)}>
                  {sendable.length > 1 ? `Upload ${sendable.length} files` : 'Upload file'}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
