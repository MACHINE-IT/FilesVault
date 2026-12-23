'use client';

import Link from 'next/link';
import { Activity, AlertCircle, Clock, FileText, HardDrive } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatBytes, formatDateTime } from '@/lib/format';
import { ACTIVITY_LABEL } from '../activity';
import { CategoryIcon } from '../categories';
import { useActivity, useSummary } from '../hooks';
import type { VaultDocument } from '../types';
import { ErrorState } from './error-state';
import { ExpiryBadge } from './expiry-badge';
import { StorageAlert, StorageMeter } from './storage-meter';
import { UploadDialog } from './upload-dialog';

function Stat({ icon: Icon, label, value, hint }: { icon: typeof FileText; label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          <Icon className="size-4" aria-hidden /> {label}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold">{value}</p>
        {hint}
      </CardContent>
    </Card>
  );
}

function DocLink({ doc }: { doc: VaultDocument }) {
  return (
    <li>
      <Link
        href={`/folders/${doc.folderId}?doc=${doc.id}`}
        className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md px-2 py-1 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 text-sm font-medium wrap-anywhere">{doc.title}</span>
        <ExpiryBadge expiresAt={doc.expiresAt} />
      </Link>
    </li>
  );
}

export function Dashboard() {
  const summary = useSummary();
  const activity = useActivity({ limit: 6 });

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Your documents at a glance.</p>
        </div>
        <UploadDialog />
      </div>

      {summary.isError ? (
        <ErrorState title="We could not load your dashboard" onRetry={() => void summary.refetch()}>
          Check your connection and try again.
        </ErrorState>
      ) : summary.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" role="status" aria-label="Loading dashboard">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          <StorageAlert used={summary.data.storageUsedBytes} quota={summary.data.quotaBytes} />
          <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={FileText} label="Documents" value={summary.data.totalDocuments} />
            <Stat
              icon={HardDrive}
              label="Storage used"
              value={formatBytes(summary.data.storageUsedBytes)}
              hint={
                <div className="mt-2">
                  <StorageMeter used={summary.data.storageUsedBytes} quota={summary.data.quotaBytes} showWarning={false} />
                </div>
              }
            />
            <Stat icon={Clock} label="Expiring in 30 days" value={summary.data.expiringSoon.length} />
            <Stat icon={AlertCircle} label="Expired" value={summary.data.expired.length} />
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Needs attention</CardTitle>
                <CardDescription>Expired and expiring documents.</CardDescription>
              </CardHeader>
              <CardContent>
                {summary.data.expired.length + summary.data.expiringSoon.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing is expiring soon. We will remind you before anything does.</p>
                ) : (
                  <ul className="grid gap-1">
                    {[...summary.data.expired, ...summary.data.expiringSoon].map((d) => (
                      <DocLink key={d.id} doc={d} />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent uploads</CardTitle>
              </CardHeader>
              <CardContent>
                {summary.data.recent.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No documents yet. Upload your first one to get started.</p>
                ) : (
                  <ul className="grid gap-1">
                    {summary.data.recent.map((d) => (
                      <DocLink key={d.id} doc={d} />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Folders</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid grid-cols-2 gap-2">
                  {summary.data.byFolder.map((f) => (
                    <li key={f.id}>
                      <Link
                        href={`/folders/${f.id}`}
                        className="flex min-h-11 items-center gap-3 rounded-lg border p-2 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        <CategoryIcon category={f.category} className="size-8" />
                        <span className="min-w-0 text-sm">
                          <span className="block font-medium wrap-anywhere">{f.name}</span>
                          <span className="text-muted-foreground">{f.count === 1 ? '1 document' : `${f.count} documents`}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="size-4" aria-hidden /> Recent activity
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                {activity.isPending ? (
                  <div className="grid gap-2" role="status" aria-label="Loading activity">
                    <Skeleton className="h-8" />
                    <Skeleton className="h-8" />
                    <Skeleton className="h-8" />
                  </div>
                ) : activity.isError ? (
                  <p className="text-sm text-destructive">Activity could not be loaded. Refresh to try again.</p>
                ) : (
                  <ul className="grid gap-2">
                    {activity.data.length === 0 ? <li className="text-sm text-muted-foreground">Nothing has happened yet.</li> : null}
                    {activity.data.map((a) => (
                      <li key={a.id} className="flex flex-wrap justify-between gap-x-3 text-sm">
                        <span className="min-w-0 wrap-anywhere">
                          {ACTIVITY_LABEL[a.action]} {a.subject ? <span className="font-medium">{a.subject}</span> : null}
                        </span>
                        <span className="text-muted-foreground">{formatDateTime(a.at)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href="/activity" className="w-fit text-sm font-medium underline underline-offset-2">
                  See all activity
                </Link>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
