'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { verifyPassword } from '@/features/account/api';

/** How long a password check counts as "fresh" (docs/frontend-design-guidelines.md, "Re-authentication"). */
const FRESH_MS = 5 * 60_000;

interface Reauth {
  /** Resolves true when the person is verified (now or recently), false if they cancel. */
  confirm: (reason: string) => Promise<boolean>;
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
  const freshUntil = useRef(0);
  const settle = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((why: string) => {
    if (Date.now() < freshUntil.current) return Promise.resolve(true);
    setPassword('');
    setError('');
    setReason(why);
    return new Promise<boolean>((resolve) => {
      settle.current = resolve;
    });
  }, []);

  const value = useMemo(() => ({ confirm }), [confirm]);

  function finish(ok: boolean) {
    settle.current?.(ok);
    settle.current = null;
    setReason(null);
    setPassword('');
  }

  async function submit() {
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setChecking(true);
    try {
      await verifyPassword(password);
      freshUntil.current = Date.now() + FRESH_MS;
      finish(true);
    } catch {
      setError('That password is not right. Try again.');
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
            <DialogDescription>{reason}. Enter your password to continue.</DialogDescription>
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
              <Label htmlFor="reauth-password">Password</Label>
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
