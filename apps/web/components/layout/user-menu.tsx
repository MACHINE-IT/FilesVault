'use client';

import Link from 'next/link';
import { useState } from 'react';
import { LogOut, Settings } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { clearExpanded } from '@/features/vault/expanded-folders';
import { useProfile } from '@/features/account/hooks';
import { signOut } from '@/features/auth/api';
import { leaveTo } from '@/lib/navigate';

export function UserMenu() {
  const profile = useProfile().data;
  const [leaving, setLeaving] = useState(false);
  const initials = (profile?.name ?? '')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Account menu" className="rounded-full">
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{initials || '?'}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <span className="block wrap-anywhere">{profile?.name ?? '…'}</span>
          <span className="block text-xs font-normal text-muted-foreground wrap-anywhere">{profile?.email ?? ''}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings aria-hidden /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={leaving}
          onSelect={(e) => {
            e.preventDefault();
            setLeaving(true);
            void signOut()
              .then(() => {
                clearExpanded();
                // A full page load, not a client navigation: it also empties every in-memory copy of the person's data.
                leaveTo('/login');
              })
              .catch((err: unknown) => {
                setLeaving(false);
                toast.error(err instanceof Error ? err.message : 'Could not sign out. Try again in a moment.');
              });
          }}
        >
          <LogOut aria-hidden /> {leaving ? 'Signing out…' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
