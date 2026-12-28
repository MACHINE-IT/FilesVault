'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { MIN_PASSWORD_LENGTH } from '@/features/account/api';
import { resetPassword } from '../api';
import { resetPasswordSchema } from '../schemas';
import { AuthCard } from './auth-card';
import { FormError } from './form-error';
import { PasswordField } from './password-field';

type Values = z.infer<typeof resetPasswordSchema>;

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token');
  const [error, setError] = useState('');
  const form = useForm<Values>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '' } });

  if (!token || params.get('error')) {
    return (
      <AuthCard
        title="This link did not work"
        description="It may have expired or already been used. Ask for a new one."
        footer={
          <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
            Back to sign in
          </Link>
        }
      >
        <Button asChild size="lg" className="w-full">
          <Link href="/forgot-password">Ask for a new link</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password" description="You will be signed out everywhere else once it is changed.">
      <form
        className="grid gap-4"
        noValidate
        onSubmit={form.handleSubmit(async ({ password }) => {
          setError('');
          try {
            await resetPassword(token, password);
            toast.success('Password changed', { description: 'Sign in with your new password.' });
            router.replace('/login');
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong. Try again in a moment.');
          }
        })}
      >
        <FormError>{error}</FormError>
        <PasswordField
          id="rp-password"
          label="New password"
          autoComplete="new-password"
          autoFocus
          hint={`At least ${String(MIN_PASSWORD_LENGTH)} characters. A few random words works well.`}
          error={form.formState.errors.password?.message}
          {...form.register('password')}
        />
        <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          Change password
        </Button>
      </form>
    </AuthCard>
  );
}
