'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { resendVerification } from '../api';
import { AuthCard } from './auth-card';

const COOLDOWN_SECONDS = 60;

/** "Check your inbox": shown after sign-up and after a sign-in attempt on an address that is not confirmed yet. */
export function CheckEmail() {
  const params = useSearchParams();
  const email = params.get('email') ?? '';
  const [wait, setWait] = useState(COOLDOWN_SECONDS);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    setSending(true);
    try {
      await resendVerification(email);
      toast.success('We sent another email');
      setWait(COOLDOWN_SECONDS);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the email. Try again in a moment.');
    } finally {
      setSending(false);
    }
  }

  return (
    <AuthCard
      title="Check your email"
      footer={
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      <div className="flex justify-center">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <MailCheck className="size-7" aria-hidden />
        </span>
      </div>
      <p className="text-center text-sm">
        {email ? (
          <>
            We sent a link to <strong className="wrap-anywhere">{email}</strong>. Open it to confirm your address and finish signing in.
          </>
        ) : (
          'We sent you a link. Open it to confirm your address and finish signing in.'
        )}
      </p>
      <p className="text-center text-sm text-muted-foreground">It can take a minute. Look in your spam folder too. The link works for one hour.</p>
      {process.env.NODE_ENV !== 'production' ? (
        <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          <strong className="text-foreground">Development:</strong> no email is sent. The link is printed in the terminal where the API runs.
        </p>
      ) : null}
      {email ? (
        <Button type="button" variant="outline" className="w-full" disabled={wait > 0} loading={sending} onClick={() => void resend()}>
          {wait > 0 ? `Send again in ${String(wait)}s` : 'Send the email again'}
        </Button>
      ) : null}
    </AuthCard>
  );
}
