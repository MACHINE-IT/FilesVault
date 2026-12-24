'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { MIN_PASSWORD_LENGTH } from '@/features/account/api';
import { signUp } from '../api';
import { signUpSchema, type SignUpValues } from '../schemas';
import { AuthCard } from './auth-card';
import { FormError } from './form-error';
import { GoogleButton } from './google-button';
import { PasswordField } from './password-field';
import { TextField } from './text-field';

export function SignUpForm() {
  const router = useRouter();
  const [error, setError] = useState('');
  const form = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: '', email: '', password: '' },
  });
  const errors = form.formState.errors;

  return (
    <AuthCard
      title="Create your account"
      description="It takes a minute. We will email you a link to confirm your address."
      footer={
        <span>
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
            Sign in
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
            await signUp(values);
            // The same screen for every address, new or not, so it never says which accounts exist.
            router.push(`/verify-email?email=${encodeURIComponent(values.email)}`);
          } catch (err) {
            setError(
              err instanceof Error ? err.message : 'Something went wrong. Try again in a moment.',
            );
          }
        })}
      >
        <FormError>{error}</FormError>
        <TextField
          id="su-name"
          label="Your name"
          autoComplete="name"
          maxLength={80}
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          id="su-email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.email?.message}
          {...form.register('email')}
        />
        <PasswordField
          id="su-password"
          label="Password"
          autoComplete="new-password"
          hint={`At least ${String(MIN_PASSWORD_LENGTH)} characters. A few random words works well.`}
          error={errors.password?.message}
          {...form.register('password')}
        />
        <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          Create account
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          We never store Aadhaar or PAN numbers.
        </p>
      </form>
      <GoogleButton next="/dashboard" label="Sign up with Google" />
    </AuthCard>
  );
}
