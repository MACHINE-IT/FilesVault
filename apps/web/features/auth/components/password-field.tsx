'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props extends Omit<React.ComponentProps<typeof Input>, 'type' | 'id'> {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  /** Link or text shown on the label row, e.g. "Forgot password?". */
  aside?: React.ReactNode;
}

/** A password box with a Show button. Showing the password beats a second "confirm" box: fewer typos, fewer fields. */
export function PasswordField({ id, label, error, hint, aside, ...props }: Props) {
  const [shown, setShown] = useState(false);
  const noteId = `${id}-note`;
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {aside}
      </div>
      <div className="relative">
        <Input id={id} type={shown ? 'text' : 'password'} className="pr-12" aria-invalid={!!error} aria-describedby={noteId} spellCheck={false} autoCapitalize="none" {...props} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-1/2 right-0 -translate-y-1/2"
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          onClick={() => setShown((v) => !v)}
        >
          {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </Button>
      </div>
      {error ? (
        <p id={noteId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={noteId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : (
        <span id={noteId} />
      )}
    </div>
  );
}
