'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Laptop, Smartphone } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useReauth } from '@/components/reauth-provider';
import { ApiError } from '@/features/vault/api';
import { changePassword, MIN_PASSWORD_LENGTH, passwordChangeSchema } from '@/features/account/api';
import { accountKeys, useRevokeSessions, useSessions } from '@/features/account/hooks';
import { useQueryClient } from '@tanstack/react-query';
import { vaultKeys } from '@/features/vault/hooks';
import { formatDateTime } from '@/lib/format';

type Values = z.infer<typeof passwordChangeSchema>;

function Field({ id, label, error, hint, ...props }: { id: string; label: string; error?: string; hint?: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="password" aria-invalid={!!error} aria-describedby={`${id}-note`} {...props} />
      {error ? (
        <p id={`${id}-note`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function PasswordForm() {
  const qc = useQueryClient();
  const form = useForm<Values>({ resolver: zodResolver(passwordChangeSchema), defaultValues: { current: '', next: '', confirm: '' } });
  const errors = form.formState.errors;

  return (
    <form
      className="grid max-w-sm gap-4"
      noValidate
      onSubmit={form.handleSubmit(async (values) => {
        try {
          await changePassword({ current: values.current, next: values.next });
          toast.success('Password changed', { description: 'Your other devices were signed out.' });
          form.reset();
          await Promise.all([qc.invalidateQueries({ queryKey: vaultKeys.all }), qc.invalidateQueries({ queryKey: accountKeys.sessions })]);
        } catch (err) {
          if (err instanceof ApiError && err.code === 'WRONG_PASSWORD') form.setError('current', { message: err.message });
          else toast.error('Could not change your password. Try again in a moment.');
        }
      })}
    >
      <Field id="pw-current" label="Current password" autoComplete="current-password" error={errors.current?.message} {...form.register('current')} />
      <Field id="pw-next" label="New password" autoComplete="new-password" hint={`At least ${MIN_PASSWORD_LENGTH} characters. A few random words works well.`} error={errors.next?.message} {...form.register('next')} />
      <Field id="pw-confirm" label="Confirm new password" autoComplete="new-password" error={errors.confirm?.message} {...form.register('confirm')} />
      <Button type="submit" loading={form.formState.isSubmitting} className="w-fit">
        Change password
      </Button>
    </form>
  );
}

function Sessions() {
  const sessions = useSessions();
  const revoke = useRevokeSessions();
  const reauth = useReauth();

  async function signOut(id: string | 'others', reason: string) {
    if (await reauth.confirm(reason)) revoke.mutate(id);
  }

  if (sessions.isPending) return <Skeleton className="h-24" />;
  if (sessions.isError) return <p className="text-sm text-destructive">Your devices could not be loaded. Refresh to try again.</p>;
  const others = sessions.data.filter((s) => !s.current);

  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {sessions.data.map((s) => {
          const Icon = s.device.toLowerCase().includes('iphone') || s.device.toLowerCase().includes('android') ? Smartphone : Laptop;
          return (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <span className="flex min-w-0 items-center gap-3">
                <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 text-sm">
                  <span className="block font-medium wrap-anywhere">
                    {s.device} {s.current ? <Badge variant="success">This device</Badge> : null}
                  </span>
                  <span className="text-muted-foreground">{s.current ? 'Active now' : `Last active ${formatDateTime(s.lastActiveAt)}`}</span>
                </span>
              </span>
              {s.current ? null : (
                <Button variant="outline" size="sm" disabled={revoke.isPending} onClick={() => void signOut(s.id, `Signing out ${s.device}`)} aria-label={`Sign out ${s.device}`}>
                  Sign out
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {others.length > 0 ? (
        <Button variant="outline" className="w-fit" disabled={revoke.isPending} onClick={() => void signOut('others', 'Signing out your other devices')}>
          Sign out of all other devices
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">You are not signed in anywhere else.</p>
      )}
    </div>
  );
}

export function SecurityCard() {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Choose a password you do not use anywhere else.</CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Where you are signed in</CardTitle>
          <CardDescription>Sign out of any device you do not recognise.</CardDescription>
        </CardHeader>
        <CardContent>
          <Sessions />
        </CardContent>
      </Card>
    </>
  );
}
