'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useReauth } from '@/components/reauth-provider';
import { ApiError } from '@/features/vault/api';
import { deleteAccount, exportData } from '@/features/account/api';
import { useProfile } from '@/features/account/hooks';
import { leaveTo } from '@/lib/navigate';

const CONFIRM_WORD = 'DELETE';

function DeleteAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [word, setWord] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Google-only accounts have no password; the server then asks for a recent sign-in.
  const hasPassword = useProfile().data?.hasPassword ?? true;

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await deleteAccount(hasPassword ? password : undefined);
      toast.success('Your account and documents were deleted');
      leaveTo('/login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete your account. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        onOpenChange(next);
        if (!next) {
          setWord('');
          setPassword('');
          setError('');
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete your account</DialogTitle>
          <DialogDescription>
            This permanently deletes your account, every document and all earlier versions. It cannot be undone. Export your data first if you want a copy.
          </DialogDescription>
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
            <Label htmlFor="delete-word">Type {CONFIRM_WORD} to confirm</Label>
            <Input id="delete-word" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
          </div>
          <div className="grid gap-2">
            {hasPassword ? (
              <>
                <Label htmlFor="delete-password">Your password</Label>
                <Input
                  id="delete-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  aria-invalid={!!error}
                  aria-describedby="delete-error"
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">You sign in with Google. To delete your account you must have signed in within the last 5 minutes.</p>
            )}
            {error ? (
              <p id="delete-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" loading={busy} disabled={word !== CONFIRM_WORD || (hasPassword && !password)}>
              Delete my account
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DataCard() {
  const reauth = useReauth();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function download() {
    try {
      let data: Record<string, unknown> | undefined;
      const confirmed = await reauth.run('Exporting your data', async () => {
        setExporting(true);
        data = await exportData();
      });
      if (!confirmed) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `filesvault-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success('Your data was exported');
    } catch {
      toast.error('Could not export your data. Try again in a moment.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Your data</CardTitle>
          <CardDescription>Download a copy of your profile and folders as a JSON file. The files themselves are not included.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" loading={exporting} onClick={() => void download()}>
            <Download aria-hidden /> Export my data
          </Button>
        </CardContent>
      </Card>
      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-destructive">Delete account</CardTitle>
          <CardDescription>Permanently remove your account and everything in it.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setDeleting(true)}>
            Delete my account
          </Button>
        </CardContent>
      </Card>
      <DeleteAccountDialog open={deleting} onOpenChange={setDeleting} />
    </>
  );
}
