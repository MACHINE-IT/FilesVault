'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Download, ShieldCheck, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { confirmTwoFactor, disableTwoFactor, newRecoveryCodes, startTwoFactor, type TwoFactorSetup } from '@/features/account/api';
import { accountKeys, useProfile } from '@/features/account/hooks';
import { PasswordField } from '@/features/auth/components/password-field';
import { FormError } from '@/features/auth/components/form-error';

type Step = { name: 'password' } | { name: 'scan'; setup: TwoFactorSetup } | { name: 'codes'; codes: string[] };

/** Asks for the password, runs the action, and shows what went wrong in place. */
function PasswordStep<T>({ action, label, onDone }: { action: (password: string) => Promise<T>; label: string; onDone: (result: T) => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid grid-cols-1 gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!password) {
          setError('Enter your password.');
          return;
        }
        setBusy(true);
        setError('');
        action(password)
          .then(onDone)
          .catch((err: unknown) => {
            setError(err instanceof Error ? err.message : 'Something went wrong. Try again in a moment.');
            setBusy(false);
          });
      }}
    >
      <FormError>{error && !error.toLowerCase().includes('password') ? error : ''}</FormError>
      <PasswordField
        id="tf-password"
        label="Your password"
        autoComplete="current-password"
        autoFocus
        value={password}
        error={error.toLowerCase().includes('password') ? error : undefined}
        onChange={(e) => {
          setPassword(e.target.value);
          setError('');
        }}
      />
      <DialogFooter>
        <Button type="submit" loading={busy}>
          {label}
        </Button>
      </DialogFooter>
    </form>
  );
}

function RecoveryCodes({ codes, onSaved, finishLabel }: { codes: string[]; onSaved: () => void; finishLabel: string }) {
  const [saved, setSaved] = useState(false);
  const text = codes.join('\n');

  function download() {
    const url = URL.createObjectURL(new Blob([`FilesVault recovery codes\nEach code works once.\n\n${text}\n`], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'filesvault-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm">
        If you lose your phone, each of these codes lets you in <strong>once</strong>. Keep them somewhere safe, like a password manager. They are shown only now.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-3 font-mono text-sm" aria-label="Recovery codes">
        {codes.map((code) => (
          <li key={code} className="tabular-nums">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => toast.success('Codes copied'));
          }}
        >
          <Copy aria-hidden /> Copy
        </Button>
        <Button type="button" variant="outline" onClick={download}>
          <Download aria-hidden /> Download
        </Button>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 size-5" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        <span>I saved these codes somewhere safe.</span>
      </label>
      <DialogFooter>
        <Button type="button" disabled={!saved} onClick={onSaved}>
          {finishLabel}
        </Button>
      </DialogFooter>
    </div>
  );
}

function ScanStep({ setup, onVerified }: { setup: TwoFactorSetup; onVerified: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  function verify(value: string) {
    setBusy(true);
    setError('');
    confirmTwoFactor(value)
      .then(onVerified)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'That code did not work.');
        setCode('');
        setBusy(false);
      });
  }

  return (
    <div className="grid gap-4">
      <ol className="grid gap-3 text-sm">
        <li>
          <strong>1.</strong> Open an authenticator app (Google Authenticator, Microsoft Authenticator, Authy or your password manager).
        </li>
        <li>
          <strong>2.</strong> Scan this picture, or type the key below.
        </li>
      </ol>
      <div className="flex justify-center">
        <div className="rounded-lg border bg-white p-3">
          <QRCodeSVG value={setup.uri} size={176} level="M" bgColor="#ffffff" fgColor="#000000" title="Setup code for your authenticator app" />
        </div>
      </div>
      <div className="grid gap-2 text-sm">
        <span className="text-muted-foreground">Cannot scan? Type this key into the app:</span>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 rounded-md bg-muted px-3 py-2 font-mono text-sm tracking-wider wrap-anywhere select-all">{setup.key.replace(/(.{4})/g, '$1 ').trim()}</code>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Copy the key"
            onClick={() => {
              void navigator.clipboard.writeText(setup.key).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </Button>
        </div>
        <a href={setup.uri} className="inline-flex w-fit items-center gap-2 text-sm underline underline-offset-4 md:hidden">
          <Smartphone className="size-4" aria-hidden /> Open in my authenticator app
        </a>
      </div>
      <form
        className="grid gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{6}$/.test(code)) verify(code);
          else setError('Enter the 6 digits from your app.');
        }}
      >
        <FormError>{error}</FormError>
        <div className="grid gap-2">
          <Label htmlFor="tf-verify">
            <strong>3.</strong>&nbsp;Enter the 6-digit code your app shows
          </Label>
          <Input
            id="tf-verify"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="text-center text-xl tracking-[0.5em]"
            value={code}
            aria-invalid={!!error}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
              setCode(digits);
              setError('');
              if (digits.length === 6) verify(digits);
            }}
          />
        </div>
        <DialogFooter>
          <Button type="submit" loading={busy}>
            Turn on 2FA
          </Button>
        </DialogFooter>
      </form>
    </div>
  );
}

function SetupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>({ name: 'password' });

  function close() {
    onOpenChange(false);
    setStep({ name: 'password' });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Once 2FA is on, the codes are shown only here: do not let a stray click close them before they are saved.
        if (!next && step.name === 'codes') return;
        if (!next) close();
        else onOpenChange(true);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{step.name === 'codes' ? 'Save your recovery codes' : 'Turn on 2-step verification'}</DialogTitle>
          <DialogDescription>
            {step.name === 'password' ? 'Confirm your password to start.' : step.name === 'scan' ? 'Connect an authenticator app.' : '2FA is on. One last thing.'}
          </DialogDescription>
        </DialogHeader>
        {step.name === 'password' ? (
          <PasswordStep action={startTwoFactor} label="Continue" onDone={(setup) => setStep({ name: 'scan', setup })} />
        ) : step.name === 'scan' ? (
          <ScanStep
            setup={step.setup}
            onVerified={() => {
              setStep({ name: 'codes', codes: step.setup.recoveryCodes });
              void qc.invalidateQueries({ queryKey: accountKeys.profile });
            }}
          />
        ) : (
          <RecoveryCodes
            codes={step.codes}
            finishLabel="Done"
            onSaved={() => {
              toast.success('2-step verification is on');
              close();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ManageDialog({ mode, onClose }: { mode: 'disable' | 'codes' | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [codes, setCodes] = useState<string[] | null>(null);

  function finish() {
    setCodes(null);
    onClose();
  }

  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(next) => {
        if (next || codes) return; // fresh codes must be saved first
        finish();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{codes ? 'Your new recovery codes' : mode === 'disable' ? 'Turn off 2-step verification' : 'Make new recovery codes'}</DialogTitle>
          <DialogDescription>
            {codes ? 'The old codes no longer work.' : mode === 'disable' ? 'Your account will be protected by your password alone.' : 'The old codes will stop working.'}
          </DialogDescription>
        </DialogHeader>
        {codes ? (
          <RecoveryCodes codes={codes} finishLabel="Done" onSaved={finish} />
        ) : mode === 'disable' ? (
          <PasswordStep
            action={disableTwoFactor}
            label="Turn off"
            onDone={() => {
              toast.success('2-step verification is off');
              void qc.invalidateQueries({ queryKey: accountKeys.profile });
              finish();
            }}
          />
        ) : mode === 'codes' ? (
          <PasswordStep action={newRecoveryCodes} label="Make new codes" onDone={setCodes} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function TwoFactorCard() {
  const profile = useProfile();
  const [setting, setSetting] = useState(false);
  const [managing, setManaging] = useState<'disable' | 'codes' | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          2-step verification {profile.data ? <Badge variant={profile.data.twoFactorEnabled ? 'success' : 'neutral'}>{profile.data.twoFactorEnabled ? 'On' : 'Off'}</Badge> : null}
        </CardTitle>
        <CardDescription>Asks for a code from an app on your phone when you sign in, so a stolen password is not enough.</CardDescription>
      </CardHeader>
      <CardContent>
        {profile.isPending ? (
          <Skeleton className="h-10 w-40" />
        ) : profile.isError ? (
          <p className="text-sm text-destructive">This could not be loaded. Refresh to try again.</p>
        ) : !profile.data.hasPassword ? (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            You sign in with Google, which has its own verification. Turn on 2-step verification in your Google account.
          </p>
        ) : profile.data.twoFactorEnabled ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setManaging('codes')}>
              Make new recovery codes
            </Button>
            <Button variant="outline" onClick={() => setManaging('disable')}>
              Turn off
            </Button>
          </div>
        ) : (
          <Button onClick={() => setSetting(true)}>Turn on</Button>
        )}
      </CardContent>
      <SetupDialog open={setting} onOpenChange={setSetting} />
      <ManageDialog mode={managing} onClose={() => setManaging(null)} />
    </Card>
  );
}
