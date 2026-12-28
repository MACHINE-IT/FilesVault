'use client';

import { useRef, useState } from 'react';
import { ALLOWED_MIME_TYPES, MAX_FILE_BYTES } from '@filesvault/shared';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { formatBytes } from '@/lib/format';
import { ApiError, replaceDocumentFile } from '../api';
import { useInvalidateAfterUpload } from '../hooks';
import type { VaultDocument } from '../types';
import { FileName } from './file-name';

const MAX_MB = MAX_FILE_BYTES / 1024 / 1024;

function problem(file: File): string | undefined {
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) return 'Unsupported type. Use PDF, JPG, PNG or DOCX.';
  if (file.size > MAX_FILE_BYTES) return `Larger than ${MAX_MB} MB.`;
  return undefined;
}

/** Replaces the file in place. The current file is kept as an earlier version. */
export function ReplaceFileForm({ document: doc, onDone }: { document: VaultDocument; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const invalidate = useInvalidateAfterUpload();
  const rejected = file ? problem(file) : undefined;

  async function submit() {
    if (!file || rejected) return;
    const ctl = new AbortController();
    controller.current = ctl;
    setBusy(true);
    setError('');
    try {
      await replaceDocumentFile(doc.id, file, { onProgress: setProgress, signal: ctl.signal });
      await invalidate();
      toast.success(`Replaced the file in "${doc.title}"`, { description: 'The earlier version is kept in its history.' });
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ABORTED') toast('Replace cancelled');
      else setError(err instanceof ApiError ? err.message : 'Could not replace the file. Check your connection and try again.');
    } finally {
      setBusy(false);
      setProgress(0);
      controller.current = null;
    }
  }

  return (
    <form
      className="grid grid-cols-1 gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Alert>
        <AlertDescription>
          Choose the new file. The current file stays available as version {doc.version} in the history, and the new one becomes version {doc.version + 1}. Earlier versions use storage until you delete the document for good.
        </AlertDescription>
      </Alert>
      <div className="grid gap-2">
        <Label htmlFor="replace-file">New file (PDF, JPG, PNG or DOCX, up to {MAX_MB} MB)</Label>
        <input
          id="replace-file"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.docx"
          disabled={busy}
          className="block w-full text-sm file:mr-3 file:min-h-9 file:rounded-md file:border file:bg-transparent file:px-3 file:text-sm file:font-medium"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setError('');
          }}
        />
        {file ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <FileName name={file.name} className="min-w-0 flex-1" /> <span className="shrink-0">{formatBytes(file.size)}</span>
          </p>
        ) : null}
        {rejected ? (
          <p role="alert" className="text-sm text-destructive">
            {rejected}
          </p>
        ) : null}
      </div>
      {busy ? (
        <div className="flex items-center gap-2">
          <Progress value={progress} aria-label="Uploading the new file" />
          <span className="w-10 text-right text-xs text-muted-foreground">{progress}%</span>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => (busy ? controller.current?.abort() : onDone())}>
          {busy ? 'Cancel upload' : 'Cancel'}
        </Button>
        <Button type="submit" loading={busy} disabled={!file || !!rejected}>
          Replace file
        </Button>
      </div>
    </form>
  );
}
