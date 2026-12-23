import { describe, expect, it } from 'vitest';
import { createFolderSchema, folderNameKey, folderNameSchema, MAX_FOLDER_NAME_LENGTH, moveFolderSchema, uniqueFolderName } from './folders.js';

const id = 'a'.repeat(24);

describe('folder names', () => {
  it('trims, and requires something to be left', () => {
    expect(folderNameSchema.parse(' Lab reports ')).toBe('Lab reports');
    expect(folderNameSchema.safeParse('  ').success).toBe(false);
    expect(folderNameSchema.safeParse('x'.repeat(MAX_FOLDER_NAME_LENGTH + 1)).success).toBe(false);
  });

  it('accepts other scripts and emoji, and refuses hidden or direction-changing characters', () => {
    expect(folderNameSchema.safeParse('गाड़ी के कागज़ 🚗').success).toBe(true);
    expect(folderNameSchema.safeParse('invoice\u202Efdp.exe').success).toBe(false);
    expect(folderNameSchema.safeParse('two\nlines').success).toBe(false);
    expect(folderNameSchema.safeParse('nul\u0000l').success).toBe(false);
  });

  it('treats names that differ only in case or accent encoding as the same', () => {
    expect(folderNameKey('Lab REPORTS')).toBe(folderNameKey('lab reports'));
    expect(folderNameKey('Cafe\u0301')).toBe(folderNameKey('Café'));
  });

  it('finds a free name without passing the length limit', () => {
    expect(uniqueFolderName('Scans', new Set())).toBe('Scans');
    expect(uniqueFolderName('Scans', new Set(['scans', 'scans (2)']))).toBe('Scans (3)');
    const long = 'x'.repeat(MAX_FOLDER_NAME_LENGTH);
    expect(uniqueFolderName(long, new Set([long]))).toHaveLength(MAX_FOLDER_NAME_LENGTH);
  });
});

describe('request bodies', () => {
  it('rejects unknown fields and query operators', () => {
    expect(createFolderSchema.safeParse({ name: 'A', parentId: null, ownerId: id }).success).toBe(false);
    expect(createFolderSchema.safeParse({ name: 'A', parentId: { $ne: null } }).success).toBe(false);
    expect(moveFolderSchema.safeParse({ parentId: 'not-an-id' }).success).toBe(false);
    expect(moveFolderSchema.safeParse({ parentId: null }).success).toBe(true);
    expect(createFolderSchema.parse({ name: 'A', parentId: id })).toEqual({ name: 'A', parentId: id, category: 'custom' });
  });
});
