'use client';

import { useId, useState } from 'react';
import { X } from 'lucide-react';
import { MAX_TAGS_PER_DOCUMENT, tagSchema } from '@filesvault/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  value: string[];
  onChange: (tags: string[]) => void;
  label?: string;
  id?: string;
}

/** Type a tag and press Enter or comma. Tags are lower-cased and checked with the shared rules. */
export function TagInput({ value, onChange, label = 'Tags (optional)', id }: Props) {
  const autoId = useId();
  const inputId = id ?? `tags-${autoId}`;
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const full = value.length >= MAX_TAGS_PER_DOCUMENT;

  function add(raw: string) {
    const text = raw.trim();
    if (!text) return;
    const parsed = tagSchema.safeParse(text);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check this tag.');
      return;
    }
    if (value.includes(parsed.data)) {
      setDraft('');
      setError('');
      return;
    }
    if (full) {
      setError(`Use up to ${MAX_TAGS_PER_DOCUMENT} tags.`);
      return;
    }
    onChange([...value, parsed.data]);
    setDraft('');
    setError('');
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={inputId}>{label}</Label>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Current tags">
          {value.map((tag) => (
            <li key={tag}>
              <Badge variant="outline" className="gap-1 pr-0.5">
                <span className="wrap-anywhere">{tag}</span>
                <Button type="button" variant="ghost" size="icon" className="size-6" aria-label={`Remove tag ${tag}`} onClick={() => onChange(value.filter((t) => t !== tag))}>
                  <X aria-hidden />
                </Button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <Input
        id={inputId}
        value={draft}
        autoComplete="off"
        placeholder={full ? 'Tag limit reached' : 'Type a tag and press Enter'}
        disabled={full}
        aria-invalid={!!error}
        aria-describedby={`${inputId}-hint`}
        onChange={(e) => {
          const text = e.target.value;
          if (text.endsWith(',')) add(text.slice(0, -1));
          else {
            setDraft(text);
            setError('');
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault(); // keep Enter from submitting the surrounding form
            add(draft);
          } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => add(draft)}
      />
      <p id={`${inputId}-hint`} className={error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'} role={error ? 'alert' : undefined}>
        {error || `Up to ${MAX_TAGS_PER_DOCUMENT} tags. Use them to find documents later.`}
      </p>
    </div>
  );
}
