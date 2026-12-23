import { describe, expect, it } from 'vitest';
import { MAX_TAGS_PER_DOCUMENT, notesSchema, reminderDaysSchema, tagSchema, tagsSchema } from './documents.js';

describe('tags', () => {
  it('lower-cases, trims and removes duplicates', () => {
    expect(tagsSchema.parse(['  Tax ', 'tax', 'Passport'])).toEqual(['tax', 'passport']);
  });

  it('rejects odd characters, empty tags and too many tags', () => {
    expect(tagSchema.safeParse('<script>').success).toBe(false);
    expect(tagSchema.safeParse('   ').success).toBe(false);
    const many = Array.from({ length: MAX_TAGS_PER_DOCUMENT + 1 }, (_, i) => `tag${String(i)}`);
    expect(tagsSchema.safeParse(many).success).toBe(false);
  });
});

describe('other fields', () => {
  it('limits notes and reminder choices', () => {
    expect(notesSchema.safeParse('x'.repeat(2001)).success).toBe(false);
    expect(reminderDaysSchema.safeParse(14).success).toBe(true);
    expect(reminderDaysSchema.safeParse(null).success).toBe(true);
    expect(reminderDaysSchema.safeParse(5).success).toBe(false);
  });
});
