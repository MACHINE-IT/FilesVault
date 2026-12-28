'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { leaveTo } from '@/lib/navigate';
import { signIn } from '../api';
import { safeNext, signInSchema, type SignInValues } from '../schemas';
import { AuthCard } from './auth-card';
import { FormError } from './form-error';
import { GoogleButton } from './google-button';
import { PasswordField } from './password-field';
import { TextField } from './text-field';

export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const [error, setError] = useState(params.get('error') === 'google' ? 'Google sign-in did not work. Try again, or use your email and password.' : '');
  const form = useForm<SignInValues>({ resolver: zodResolver(signInSchema), defaultValues: { email: '', password: '' } });
  const errors = form.formState.errors;

  return (
    <AuthCard
      title="Sign in"
      description="Welcome back. Your documents are waiting."
      footer={
        <span>
          New here?{' '}
          <Link href="/sign-up" className="font-medium text-foreground underline underline-offset-4">
            Create an account
          </Link>
        </span>
      }
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={form.handleSubmit(async (values) => {
          setError('');
          try {
            const result = await signIn(values);
            if (result === 'unverified') router.push(`/verify-email?email=${encodeURIComponent(values.email)}&again=1`);
            else if (result === 'two-factor') router.push(`/two-factor?next=${encodeURIComponent(next)}`);
            // A full page load, so nothing the client kept from being signed out can hold the screen here.
            else leaveTo(next);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong. Try again in a moment.');
            form.resetField('password');
          }
        })}
      >
        <FormError>{error}</FormError>
        <TextField id="si-email" label="Email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus error={errors.email?.message} {...form.register('email')} />
        <PasswordField
          id="si-password"
          label="Password"
          autoComplete="current-password"
          error={errors.password?.message}
          aside={
            <Link href="/forgot-password" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Forgot password?
            </Link>
          }
          {...form.register('password')}
        />
        <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>
            <GoogleButton next={next} label="Continue with Google" />

    </AuthCard>
  );
}
