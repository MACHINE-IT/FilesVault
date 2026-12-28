'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { resendVerification } from '../api';
import { emailSchema } from '@filesvault/shared';
import { AuthCard } from './auth-card';
import { FormError } from './form-error';
import { TextField } from './text-field';

/** Where the link in the confirmation email lands. Success means the person is already signed in. */
export function EmailVerified() {
  const params = useSearchParams();
  const failed = params.get('error') !== null;
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');

  if (!failed) {
    return (
      <AuthCard title="Email confirmed" description="Your address is confirmed and you are signed in.">
        <div className="flex justify-center">
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-success/10 text-success">
            <CircleCheck className="size-7" aria-hidden />
          </span>
        </div>
        <Button asChild size="lg" className="w-full">
          <Link href="/dashboard">Open my vault</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="This link did not work"
      description="It may have expired or already been used. Enter your email and we will send a new one."
      footer={
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      <div className="flex justify-center">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-warning/10 text-warning">
          <TriangleAlert className="size-7" aria-hidden />
        </span>
      </div>
      {state === 'sent' ? (
        <p role="status" className="text-center text-sm">
          If that address has an account waiting to be confirmed, a new link is on its way.
        </p>
      ) : (
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = emailSchema.safeParse(email);
            if (!parsed.success) {
              setError('Enter a valid email address.');
              return;
            }
            setError('');
            setState('sending');
            resendVerification(parsed.data)
              .then(() => setState('sent'))
              .catch((err: unknown) => {
                setError(err instanceof Error ? err.message : 'Could not send the email. Try again in a moment.');
                setState('idle');
              });
          }}
        >
          <FormError>{error}</FormError>
          <TextField id="ev-email" label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" size="lg" className="w-full" loading={state === 'sending'}>
            Send a new link
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
