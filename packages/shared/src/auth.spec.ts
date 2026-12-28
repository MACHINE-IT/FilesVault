import { describe, expect, it } from 'vitest';
import { emailSchema, newPasswordSchema, personNameSchema, updateProfileSchema } from './auth.js';

describe('personNameSchema', () => {
  it('trims and normalizes', () => {
    expect(personNameSchema.parse('  Yogesh  ')).toBe('Yogesh');
    expect(personNameSchema.parse('Cafe\u0301')).toBe('Caf\u00e9');
  });
  it('rejects empty, long and hidden characters', () => {
    expect(personNameSchema.safeParse('   ').success).toBe(false);
    expect(personNameSchema.safeParse('a'.repeat(81)).success).toBe(false);
    expect(personNameSchema.safeParse('Yo\u202egesh').success).toBe(false);
    expect(personNameSchema.safeParse('Yo\u200bgesh').success).toBe(false);
  });
});

describe('emailSchema', () => {
  it('lowercases and trims', () => {
    expect(emailSchema.parse('  Person@Example.COM ')).toBe('person@example.com');
  });
  it('rejects things that are not addresses', () => {
    expect(emailSchema.safeParse('nope').success).toBe(false);
  });
});

describe('newPasswordSchema', () => {
  it('needs 12 to 128 characters', () => {
    expect(newPasswordSchema.safeParse('short').success).toBe(false);
    expect(newPasswordSchema.safeParse('a'.repeat(12)).success).toBe(true);
    expect(newPasswordSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });
});

describe('updateProfileSchema', () => {
  it('rejects unknown fields', () => {
    expect(updateProfileSchema.safeParse({ name: 'A', role: 'admin' }).success).toBe(false);
  });
});
