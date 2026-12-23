'use client';

import { useState } from 'react';
import { Activity, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';
import { ACTIVITY_LABEL, ACTIVITY_NEEDS_ATTENTION } from '../activity';
import { useActivity } from '../hooks';
import { ACTIVITY_ACTIONS, type ActivityAction } from '../types';
import { ListSkeleton } from './list-skeleton';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';

export function ActivityView() {
  const [action, setAction] = useState<ActivityAction | ''>('');
  const activity = useActivity(action ? { action } : {});

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Activity</h1>
        <p className="text-sm text-muted-foreground">A record of what happened in your vault. It cannot be edited or deleted.</p>
      </div>

      <div className="grid max-w-xs gap-2">
        <Label htmlFor="activity-filter">Show</Label>
        <Select id="activity-filter" value={action} onChange={(e) => setAction(e.target.value as ActivityAction | '')}>
          <option value="">All activity</option>
          {ACTIVITY_ACTIONS.map((a) => (
            <option key={a} value={a}>
              {ACTIVITY_LABEL[a]}
            </option>
          ))}
        </Select>
      </div>

      {activity.isError ? (
        <ErrorState title="We could not load your activity" onRetry={() => void activity.refetch()}>
          Check your connection and try again.
        </ErrorState>
      ) : activity.isPending ? (
        <ListSkeleton label="Loading activity" />
      ) : activity.data.length === 0 ? (
        <EmptyState icon={Activity} title="No activity to show">
          {action ? 'Nothing matches this filter yet.' : 'Things you do in your vault will appear here.'}
        </EmptyState>
      ) : (
        <Table>
          <caption className="sr-only">Activity log, newest first</caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col">What happened</TableHead>
              <TableHead scope="col">When</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {activity.data.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="whitespace-normal">
                  <span className="wrap-anywhere">
                    {ACTIVITY_LABEL[a.action]} {a.subject ? <span className="font-medium">{a.subject}</span> : null}
                  </span>
                  {ACTIVITY_NEEDS_ATTENTION.has(a.action) ? (
                    <Badge variant="warning" className="ml-2">
                      <TriangleAlert aria-hidden /> Worth a look
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell className="text-muted-foreground">{formatDateTime(a.at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
