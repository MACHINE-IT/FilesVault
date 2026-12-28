'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { verifyPassword } from '@/features/account/api';
import { ApiError } from '@/features/vault/api';
import { accountKeys } from '@/features/account/hooks';
import type { MeDto } from '@filesvault/shared';

/** How long a password check counts as "fresh" (docs/frontend-design-guidelines.md, "Re-authentication"). */
const FRESH_MS = 5 * 60_000;

interface Reauth {
  /** Resolves true when the person is verified (now or recently), false if they cancel. */
  confirm: (reason: string) => Promise<boolean>;
  /**
   * Confirms, then runs the action. The server decides what is still fresh, so if it asks again the person
   * is asked again, once. Resolves false if they cancel.
   */
  run: (reason: string, action: () => Promise<unknown>) => Promise<boolean>;
}

const ReauthContext = createContext<Reauth | null>(null);

export function useReauth(): Reauth {
  const ctx = useContext(ReauthContext);
  if (!ctx) throw new Error('useReauth must be used inside ReauthProvider');
  return ctx;
}

export function ReauthProvider({ children }: { children: React.ReactNode }) {
  const [reason, setReason] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const qc = useQueryClient();
  // Read from what Settings already loaded. This provider wraps the sign-in screens too, so it must not fetch by itself.
  const [hasPassword, setHasPassword] = useState(true);
  const freshUntil = useRef(0);
  const settle = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((why: string) => {
    if (Date.now() < freshUntil.current) return Promise.resolve(true);
    setHasPassword(qc.getQueryData<MeDto>(accountKeys.profile)?.hasPassword ?? true);
    setPassword('');
    setError('');
    setReason(why);
    return new Promise<boolean>((resolve) => {
      settle.current = resolve;
    });
  }, [qc]);

  const run = useCallback(
    async (why: string, action: () => Promise<unknown>) => {
      if (!(await confirm(why))) return false;
      try {
        await action();
      } catch (err) {
        if (!(err instanceof ApiError) || err.code !== 'REAUTH_REQUIRED') throw err;
        freshUntil.current = 0;
        if (!(await confirm(why))) return false;
        await action();
      }
      return true;
    },
    [confirm],
  );

  const value = useMemo(() => ({ confirm, run }), [confirm, run]);

  function finish(ok: boolean) {
    settle.current?.(ok);
    settle.current = null;
    setReason(null);
    setPassword('');
  }

  async function submit() {
    if (hasPassword && !password) {
      setError('Enter your password.');
      return;
    }
    setChecking(true);
    try {
      await verifyPassword(password);
      freshUntil.current = Date.now() + FRESH_MS;
      finish(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That password is not right. Try again.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <ReauthContext.Provider value={value}>
      {children}
      <Dialog open={reason !== null} onOpenChange={(open) => !open && !checking && finish(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm it is you</DialogTitle>
            <DialogDescription>{hasPassword ? `${reason ?? ''}. Enter your password to continue.` : `${reason ?? ''}. You signed in with Google, so we check that you signed in recently.`}</DialogDescription>
          </DialogHeader>
          <form
            className="grid grid-cols-1 gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="grid gap-2">
              {hasPassword ? <Label htmlFor="reauth-password">Password</Label> : null}
              {hasPassword ? (
                <Input
                  id="reauth-password"
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                  value={password}
                  aria-invalid={!!error}
                  aria-describedby="reauth-error"
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                />
              ) : null}
              {error ? (
                <p id="reauth-error" role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => finish(false)} disabled={checking}>
                Cancel
              </Button>
              <Button type="submit" loading={checking}>
                Continue
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </ReauthContext.Provider>
  );
}
