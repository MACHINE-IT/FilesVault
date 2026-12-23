import { z } from 'zod';

/** Limits and field rules for documents. Folder rules are in `folders.ts`. Shared so the API and the web app agree. */
export const MAX_TITLE_LENGTH = 120;
export const MAX_TAGS_PER_DOCUMENT = 10;
export const MAX_TAG_LENGTH = 30;
export const MAX_NOTES_LENGTH = 2000;

export const REMINDER_DAY_OPTIONS = [7, 14, 30, 60] as const;
export type ReminderDays = (typeof REMINDER_DAY_OPTIONS)[number];

export const documentTitleSchema = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(MAX_TITLE_LENGTH, `Use ${String(MAX_TITLE_LENGTH)} characters or fewer.`);

/** Lower-cased on the way in, so "Tax" and "tax" are one tag. */
export const tagSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Enter a tag.')
  .max(MAX_TAG_LENGTH, `Tags can be up to ${String(MAX_TAG_LENGTH)} characters.`)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u, 'Tags can use letters, numbers, spaces, - and _.');

export const tagsSchema = z
  .array(tagSchema)
  .max(MAX_TAGS_PER_DOCUMENT, `Use up to ${String(MAX_TAGS_PER_DOCUMENT)} tags.`)
  .transform((tags) => [...new Set(tags)]);

export const notesSchema = z.string().trim().max(MAX_NOTES_LENGTH, `Notes can be up to ${String(MAX_NOTES_LENGTH)} characters.`);

/** `null` means "use my default reminder time". */
export const reminderDaysSchema = z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(60)]).nullable();
