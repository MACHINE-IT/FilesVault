'use client';

import { useState } from 'react';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { requestPasswordReset } from '../api';
import { forgotPasswordSchema } from '../schemas';
import type { z } from 'zod';
import { AuthCard } from './auth-card';
import { FormError } from './form-error';
import { TextField } from './text-field';

type Values = z.infer<typeof forgotPasswordSchema>;

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState('');
  const form = useForm<Values>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } });

  const back = (
    <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
      Back to sign in
    </Link>
  );

  if (sentTo) {
    return (
      <AuthCard title="Check your email" footer={back}>
        <div className="flex justify-center">
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <MailCheck className="size-7" aria-hidden />
          </span>
        </div>
        {/* The same words whether or not the address has an account. */}
        <p className="text-center text-sm">
          If <strong className="wrap-anywhere">{sentTo}</strong> has an account, we sent a link to choose a new password. It works for one hour.
        </p>
        {process.env.NODE_ENV !== 'production' ? (
          <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
            <strong className="text-foreground">Development:</strong> no email is sent. The link is printed in the terminal where the API runs.
          </p>
        ) : null}
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Forgot your password?" description="Enter your email and we will send you a link to choose a new one." footer={back}>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={form.handleSubmit(async ({ email }) => {
          setError('');
          try {
            await requestPasswordReset(email);
            setSentTo(email);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong. Try again in a moment.');
          }
        })}
      >
        <FormError>{error}</FormError>
        <TextField id="fp-email" label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} autoFocus error={form.formState.errors.email?.message} {...form.register('email')} />
        <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          Send the link
        </Button>
      </form>
    </AuthCard>
  );
}
