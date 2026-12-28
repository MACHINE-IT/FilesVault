'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useProfile } from '@/features/account/hooks';
import { StorageMeter } from '@/features/vault/components/storage-meter';
import { DataCard } from './data-card';
import { ProfileCard } from './profile-card';
import { SecurityCard } from './security-card';
import { useReminderDays, useSaveReminderDays, useSummary } from '@/features/vault/hooks';
import { REMINDER_DAYS, type ReminderDays } from '@/features/vault/types';

const reminderSchema = z.object({ daysBefore: z.enum(['7', '14', '30', '60']) });
type ReminderValues = z.infer<typeof reminderSchema>;

const THEMES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const;

const noSubscription = () => () => {};

export function SettingsView() {
  const { theme, setTheme } = useTheme();
  // The saved theme lives in the browser, so the server cannot know it. Marking a button before
  // hydration would not match the server's HTML.
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const selectedTheme = hydrated ? theme : undefined;
  const email = useProfile().data?.email;
  const summary = useSummary();
  const reminder = useReminderDays();
  const saveReminder = useSaveReminderDays();
  const form = useForm<ReminderValues>({
    resolver: zodResolver(reminderSchema),
    defaultValues: { daysBefore: '30' },
    values: reminder.data ? { daysBefore: String(reminder.data) as ReminderValues['daysBefore'] } : undefined,
  });

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <ProfileCard />

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
        </CardHeader>
        <CardContent>
          <div role="group" aria-label="Theme" className="flex flex-wrap gap-2">
            {THEMES.map(({ value, label, icon: Icon }) => (
              <Button key={value} variant={selectedTheme === value ? 'default' : 'outline'} aria-pressed={selectedTheme === value} onClick={() => setTheme(value)}>
                <Icon aria-hidden /> {label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Expiry reminders</CardTitle>
          <CardDescription>Choose how early to be reminded. Reminder emails are not sent yet.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid max-w-xs gap-4"
            noValidate
            onSubmit={form.handleSubmit(async ({ daysBefore }) => {
              await saveReminder.mutateAsync(Number(daysBefore) as ReminderDays).catch(() => undefined);
            })}
          >
            <div className="grid gap-2">
              <Label htmlFor="reminder-days">Remind me</Label>
              <Select id="reminder-days" {...form.register('daysBefore')}>
                {REMINDER_DAYS.map((days) => (
                  <option key={days} value={String(days)}>
                    {days} days before
                  </option>
                ))}
              </Select>
              <p className="text-sm text-muted-foreground">Sent to {email ?? 'your email'}.</p>
            </div>
            <Button type="submit" loading={saveReminder.isPending} disabled={saveReminder.isPending || reminder.isPending} className="w-fit">
              Save reminders
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Storage</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          {summary.data ? (
            <StorageMeter used={summary.data.storageUsedBytes} quota={summary.data.quotaBytes} />
          ) : (
            <p className="text-sm text-muted-foreground">Loading storage…</p>
          )}
        </CardContent>
      </Card>

      <SecurityCard />
      <DataCard />
    </div>
  );
}
