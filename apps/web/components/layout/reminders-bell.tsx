'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { relativeDays } from '@/lib/format';
import { useReminders } from '@/features/vault/hooks';

/** In-app expiry reminders: documents that are expired or inside their reminder window. */
export function RemindersBell() {
  const reminders = useReminders();
  const items = reminders.data ?? [];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={items.length > 0 ? `Reminders, ${items.length} need attention` : 'Reminders'}>
          <Bell aria-hidden />
          {items.length > 0 ? (
            <span aria-hidden className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-semibold text-white">
              {items.length > 9 ? '9+' : items.length}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
        <DropdownMenuLabel>Reminders</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {reminders.isPending ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">Loading reminders…</p>
        ) : reminders.isError ? (
          <p className="px-2 py-3 text-sm text-destructive">Reminders could not be loaded.</p>
        ) : items.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">Nothing needs your attention. We will remind you before documents expire.</p>
        ) : (
          items.map(({ document: d, daysLeft }) => (
            <DropdownMenuItem key={d.id} asChild className="h-auto items-start py-2">
              <Link href={`/folders/${d.folderId}?doc=${d.id}`}>
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="font-medium wrap-anywhere">{d.title}</span>
                  <span>
                    <Badge variant={daysLeft < 0 ? 'destructive' : 'warning'}>{daysLeft < 0 ? `Expired ${relativeDays(daysLeft)}` : `Expires ${relativeDays(daysLeft)}`}</Badge>
                  </span>
                </span>
              </Link>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
