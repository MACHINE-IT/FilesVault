'use client';

import { useState } from 'react';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH, REMINDER_DAY_OPTIONS, type FolderCategory, type ReminderDays } from '@filesvault/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { dateInputToIso, isoToDateInput } from '@/lib/format';
import { useReminderDays, useUpdateDocument } from '../hooks';
import type { VaultDocument } from '../types';
import { cleanMetadata, MetadataFields } from './metadata-fields';
import { TagInput } from './tag-input';

export function EditDocumentForm({ document: doc, category, onDone }: { document: VaultDocument; category: FolderCategory; onDone: () => void }) {
  const [title, setTitle] = useState(doc.title);
  const [expiresAt, setExpiresAt] = useState(isoToDateInput(doc.expiresAt));
  const [metadata, setMetadata] = useState(doc.metadata);
  const [tags, setTags] = useState(doc.tags);
  const [notes, setNotes] = useState(doc.notes);
  const [reminder, setReminder] = useState(doc.reminderDays === null ? '' : String(doc.reminderDays));
  const [titleError, setTitleError] = useState('');
  const update = useUpdateDocument();
  const defaultDays = useReminderDays().data;

  return (
    <form
      className="grid grid-cols-1 gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) {
          setTitleError('Enter a title.');
          return;
        }
        update.mutate(
          {
            id: doc.id,
            input: {
              title,
              expiresAt: dateInputToIso(expiresAt),
              metadata: cleanMetadata(category, metadata),
              tags,
              notes,
              reminderDays: reminder === '' ? null : (Number(reminder) as ReminderDays),
            },
          },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="edit-title">Title</Label>
        <Input
          id="edit-title"
          autoFocus
          value={title}
          maxLength={MAX_TITLE_LENGTH}
          autoComplete="off"
          aria-invalid={!!titleError}
          aria-describedby="edit-title-error"
          onChange={(e) => {
            setTitle(e.target.value);
            setTitleError('');
          }}
        />
        {titleError ? (
          <p id="edit-title-error" role="alert" className="text-sm text-destructive">
            {titleError}
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetadataFields idPrefix="edit" category={category} values={metadata} onChange={setMetadata} />
        <div className="grid content-start gap-2">
          <Label htmlFor="edit-expiry">Expiry date (optional)</Label>
          <Input id="edit-expiry" type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </div>
        {expiresAt ? (
          <div className="grid content-start gap-2">
            <Label htmlFor="edit-reminder">Remind me</Label>
            <Select id="edit-reminder" value={reminder} onChange={(e) => setReminder(e.target.value)}>
              <option value="">{defaultDays ? `My default (${defaultDays} days before)` : 'My default'}</option>
              {REMINDER_DAY_OPTIONS.map((days) => (
                <option key={days} value={String(days)}>
                  {days} days before
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>
      <TagInput id="edit-tags" value={tags} onChange={setTags} />
      <div className="grid gap-2">
        <Label htmlFor="edit-notes">Notes (optional)</Label>
        <Textarea id="edit-notes" value={notes} maxLength={MAX_NOTES_LENGTH} onChange={(e) => setNotes(e.target.value)} />
        <p className="text-sm text-muted-foreground">
          {notes.length} of {MAX_NOTES_LENGTH} characters. Notes are private to you.
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={update.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={update.isPending}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
