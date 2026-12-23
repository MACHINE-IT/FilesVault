import { describe, expect, it } from 'vitest';
import { storageLevel } from './storage-meter';

describe('storageLevel', () => {
  it('warns at 80% and is full at 100%', () => {
    expect(storageLevel(79, 100)).toBe('ok');
    expect(storageLevel(80, 100)).toBe('high');
    expect(storageLevel(100, 100)).toBe('full');
    expect(storageLevel(120, 100)).toBe('full');
  });
});
