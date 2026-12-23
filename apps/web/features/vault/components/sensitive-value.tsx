'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Masked by default. Never place the value in a title, URL, toast or analytics event. */
export function SensitiveValue({ label, value }: { label: string; value: string }) {
  const [shown, setShown] = useState(false);
  const masked = '•'.repeat(Math.max(4, value.length - 4)) + value.slice(-4);
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-sm" aria-live="polite">
        {shown ? value : masked}
      </span>
      <Button variant="ghost" size="sm" onClick={() => setShown((s) => !s)} aria-pressed={shown} aria-label={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}>
        {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        {shown ? 'Hide' : 'Show'}
      </Button>
    </div>
  );
}
