'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { profileSchema } from '@/features/account/api';
import { useProfile, useUpdateProfile } from '@/features/account/hooks';

type Values = z.infer<typeof profileSchema>;

export function ProfileCard() {
  const profile = useProfile();
  const update = useUpdateProfile();
  const form = useForm<Values>({ resolver: zodResolver(profileSchema), values: profile.data ? { name: profile.data.name } : undefined });
  const error = form.formState.errors.name?.message;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>Your name appears in the app. Your email is what you sign in with.</CardDescription>
      </CardHeader>
      <CardContent>
        {profile.isPending ? (
          <Skeleton className="h-24 max-w-sm" />
        ) : profile.isError ? (
          <p className="text-sm text-destructive">Your profile could not be loaded. Refresh to try again.</p>
        ) : (
          <form className="grid max-w-sm gap-4" noValidate onSubmit={form.handleSubmit((values) => update.mutate(values))}>
            <div className="grid gap-2">
              <Label htmlFor="profile-name">Name</Label>
              <Input id="profile-name" autoComplete="name" maxLength={80} aria-invalid={!!error} aria-describedby="profile-name-error" {...form.register('name')} />
              {error ? (
                <p id="profile-name-error" role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <div className="grid gap-1">
              <span className="text-sm font-medium">Email</span>
              <span className="text-sm text-muted-foreground wrap-anywhere">{profile.data.email}</span>
            </div>
            <Button type="submit" loading={update.isPending} className="w-fit">
              Save profile
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
