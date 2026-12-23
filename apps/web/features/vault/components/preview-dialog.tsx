'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, FileText, FolderInput, History, Pencil, Replace, ShieldQuestion } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { formatBytes, formatDate } from '@/lib/format';
import { getFileUrl, recordDownload, recordView } from '../api';
import { METADATA_LABELS, SENSITIVE_METADATA_FIELDS } from '../categories';
import { useFolder, useReminderDays, vaultKeys } from '../hooks';
import type { VaultDocument } from '../types';
import { EditDocumentForm } from './edit-document-form';
import { ExpiryBadge } from './expiry-badge';
import { MoveDocumentForm } from './move-document-form';
import { ReplaceFileForm } from './replace-file-form';
import { SensitiveValue } from './sensitive-value';

interface Props {
  document: VaultDocument | null;
  onClose: () => void;
}

export function PreviewDialog({ document: doc, onClose }: Props) {
  return (
    <Dialog open={doc !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">{doc ? <DocumentDetails key={doc.id} document={doc} /> : null}</DialogContent>
    </Dialog>
  );
}

/** undefined while loading, null when there is no file. */
function useFileUrl(id: string, version: number): string | null | undefined {
  const key = `${id}:${String(version)}`;
  const [loaded, setLoaded] = useState<{ key: string; url: string | null }>();
  useEffect(() => {
    let created: string | null = null;
    let active = true;
    void getFileUrl(id).then((next) => {
      if (!active) {
        if (next) URL.revokeObjectURL(next);
        return;
      }
      created = next;
      setLoaded({ key, url: next });
    });
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
    // A new version has a new file, so reload when the version changes.
  }, [id, key]);
  // Until the file for this version has loaded, show the loading state rather than the old file.
  return loaded?.key === key ? loaded.url : undefined;
}

function Preview({ document: doc, url }: { document: VaultDocument; url: string | null | undefined }) {
  if (url === undefined) return <Skeleton className="aspect-[4/3] rounded-lg" />;
  if (url && doc.mimeType === 'application/pdf') {
    return <iframe src={url} title={`Preview of ${doc.title}`} className="aspect-[4/3] w-full rounded-lg border" />;
  }
  if (url && doc.mimeType.startsWith('image/')) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a local blob URL cannot go through next/image
      <img src={url} alt={`Preview of ${doc.title}`} className="aspect-[4/3] w-full rounded-lg border bg-muted object-contain" />
    );
  }
  return (
    <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg border bg-muted text-center text-muted-foreground">
      <FileText className="size-10" aria-hidden />
      <p className="max-w-xs px-4 text-sm">
        {url ? 'Word files cannot be previewed. Download the file to open it.' : 'This sample document has no file attached.'}
      </p>
    </div>
  );
}

function VersionHistory({ document: doc }: { document: VaultDocument }) {
  const qc = useQueryClient();
  async function download(version: number, fileName: string) {
    const url = await getFileUrl(doc.id, version);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    await recordDownload(doc.id);
    await qc.invalidateQueries({ queryKey: vaultKeys.all });
  }
  return (
    <section aria-labelledby={`versions-${doc.id}`} className="grid gap-2">
      <h3 id={`versions-${doc.id}`} className="flex items-center gap-2 text-sm font-medium">
        <History className="size-4" aria-hidden /> Earlier versions ({doc.versions.length})
      </h3>
      <ul className="grid gap-1">
        {doc.versions.map((v) => (
          <li key={v.version} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
            <span className="min-w-0 wrap-anywhere">
              <span className="font-medium">Version {v.version}</span> · {v.fileName} · {formatBytes(v.sizeBytes)}
              <span className="block text-muted-foreground">Replaced {formatDate(v.replacedAt)}</span>
            </span>
            <Button variant="outline" size="sm" onClick={() => void download(v.version, v.fileName)}>
              <Download aria-hidden /> Download
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Mode = 'view' | 'edit' | 'replace' | 'move';

const MODE_TITLE: Record<Exclude<Mode, 'view'>, string> = { edit: 'Edit details', replace: 'Replace file', move: 'Move to another folder' };

function DocumentDetails({ document: doc }: { document: VaultDocument }) {
  const [mode, setMode] = useState<Mode>('view');
  const folder = useFolder(doc.folderId);
  const defaultDays = useReminderDays().data;
  const url = useFileUrl(doc.id, doc.version);
  const qc = useQueryClient();
  const logged = () => void qc.invalidateQueries({ queryKey: vaultKeys.all });
  const back = () => setMode('view');

  useEffect(() => {
    // The real API logs the view and issues a fresh short-lived URL on every open. Never cache one.
    void recordView(doc.id).then(() => qc.invalidateQueries({ queryKey: vaultKeys.all }));
  }, [doc.id, qc]);

  const reminderText = doc.expiresAt === null ? null : doc.reminderDays !== null ? `${doc.reminderDays} days before` : `${defaultDays ?? 30} days before (your default)`;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{mode === 'view' ? doc.title : MODE_TITLE[mode]}</DialogTitle>
        <DialogDescription className="wrap-anywhere">
          {doc.fileName} · {formatBytes(doc.sizeBytes)} · Added {formatDate(doc.createdAt)}
          {doc.version > 1 ? ` · Version ${doc.version}` : ''}
        </DialogDescription>
      </DialogHeader>

      {mode === 'edit' && folder.data ? (
        <EditDocumentForm document={doc} category={folder.data.category} onDone={back} />
      ) : mode === 'replace' ? (
        <ReplaceFileForm document={doc} onDone={back} />
      ) : mode === 'move' ? (
        <MoveDocumentForm document={doc} onDone={back} />
      ) : (
        <>
          <Preview document={doc} url={url} />
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Expiry</dt>
              <dd className="mt-1">
                <ExpiryBadge expiresAt={doc.expiresAt} />
              </dd>
            </div>
            {reminderText ? (
              <div>
                <dt className="text-muted-foreground">Reminder</dt>
                <dd className="mt-1">{reminderText}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-muted-foreground">Security scan</dt>
              <dd className="mt-1">
                <Badge variant="warning" title="Malware scanning is not available yet. Only open files you trust.">
                  <ShieldQuestion aria-hidden /> Unscanned
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Folder</dt>
              <dd className="mt-1 wrap-anywhere">{folder.data?.name ?? '…'}</dd>
            </div>
            {Object.entries(doc.metadata).map(([key, value]) => (
              <div key={key} className="min-w-0">
                <dt className="text-muted-foreground">{METADATA_LABELS[key] ?? key}</dt>
                <dd className="mt-1 wrap-anywhere">
                  {SENSITIVE_METADATA_FIELDS.has(key) ? <SensitiveValue label={METADATA_LABELS[key] ?? key} value={value} /> : value}
                </dd>
              </div>
            ))}
            {doc.tags.length > 0 ? (
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Tags</dt>
                <dd className="mt-1">
                  <ul className="flex flex-wrap gap-1.5">
                    {doc.tags.map((tag) => (
                      <li key={tag}>
                        <Badge variant="outline" className="wrap-anywhere">
                          {tag}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ) : null}
            {doc.notes ? (
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Notes</dt>
                <dd className="mt-1 whitespace-pre-wrap wrap-anywhere">{doc.notes}</dd>
              </div>
            ) : null}
          </dl>
          {doc.versions.length > 0 ? <VersionHistory document={doc} /> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setMode('move')}>
              <FolderInput aria-hidden /> Move
            </Button>
            <Button variant="outline" onClick={() => setMode('replace')}>
              <Replace aria-hidden /> Replace file
            </Button>
            <Button variant="outline" onClick={() => setMode('edit')} disabled={!folder.data}>
              <Pencil aria-hidden /> Edit details
            </Button>
            {url ? (
              <Button asChild>
                <a href={url} download={doc.fileName} onClick={() => void recordDownload(doc.id).then(logged)}>
                  <Download aria-hidden /> Download
                </a>
              </Button>
            ) : (
              <Button disabled>
                <Download aria-hidden /> Download
              </Button>
            )}
          </div>
        </>
      )}
    </>
  );
}
