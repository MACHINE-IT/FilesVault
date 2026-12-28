'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { leaveTo } from '@/lib/navigate';
import { verifyLoginCode, verifyLoginRecoveryCode } from '../api';
import { authenticatorCodeSchema, recoveryCodeSchema, safeNext } from '../schemas';
import { AuthCard } from './auth-card';
import { FormError } from './form-error';
import { TextField } from './text-field';

/** The second step of sign-in for people with 2FA on. The password step already passed. */
export function TwoFactorForm() {
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(value: string) {
    const parsed = (recovery ? recoveryCodeSchema : authenticatorCodeSchema).safeParse({ code: value });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await (recovery ? verifyLoginRecoveryCode(parsed.data.code) : verifyLoginCode(parsed.data.code));
      leaveTo(next); // A full page load, as after a password sign-in.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again in a moment.');
      setCode('');
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title={recovery ? 'Use a recovery code' : 'Two-step verification'}
      description={recovery ? 'Enter one of the recovery codes you saved when you turned on 2FA. Each works once.' : 'Open your authenticator app and enter the 6-digit code for FilesVault.'}
      footer={
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit(code);
        }}
      >
        <FormError>{error}</FormError>
        {recovery ? (
          <TextField id="tf-code" label="Recovery code" autoComplete="off" autoCapitalize="none" spellCheck={false} autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
        ) : (
          <TextField
            id="tf-code"
            label="Code from your app"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            className="text-center text-xl tracking-[0.5em]"
            value={code}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
              setCode(digits);
              if (digits.length === 6) void submit(digits); // the sixth digit sends it: one less tap
            }}
          />
        )}
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Verify
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          onClick={() => {
            setRecovery((r) => !r);
            setCode('');
            setError('');
          }}
        >
          {recovery ? 'Use my authenticator app instead' : 'I cannot use my app: use a recovery code'}
        </Button>
      </form>
    </AuthCard>
  );
}
