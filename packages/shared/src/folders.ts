import { z } from 'zod';
import { folderCategorySchema } from './categories.js';
import { objectIdSchema } from './ids.js';

/** Folder tree rules, shared so the API (which enforces them) and the web app (which explains them) agree. */
export const MAX_FOLDER_DEPTH = 10;
export const MAX_FOLDERS_PER_USER = 500;
export const MAX_FOLDER_NAME_LENGTH = 60;

/**
 * Gap between neighbouring folders. A new folder goes last (highest position + step), so siblings read
 * oldest first. The gap lets a later "drag to reorder" place a folder between two others by changing one record.
 */
export const FOLDER_POSITION_STEP = 1024;

/**
 * Control characters and text-direction overrides are refused: they are invisible, and can make one
 * name look like another. Emoji and every script are fine.
 */
const INVISIBLE_OR_REVERSING = /[\p{Cc}\p{Zl}\p{Zp}\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;

export const folderNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a folder name.')
  .max(MAX_FOLDER_NAME_LENGTH, `Use ${String(MAX_FOLDER_NAME_LENGTH)} characters or fewer.`)
  .refine((name) => !INVISIBLE_OR_REVERSING.test(name), 'Remove the hidden characters from the name.')
  .transform((name) => name.normalize('NFC'));

/** What "the same name" means: "Lab Reports" and "lab reports" cannot sit side by side. */
export function folderNameKey(name: string): string {
  return name.normalize('NFC').trim().toLowerCase();
}

/** First free name of the form "Scans", "Scans (2)", "Scans (3)", within the length limit. */
export function uniqueFolderName(name: string, takenKeys: ReadonlySet<string>): string {
  if (!takenKeys.has(folderNameKey(name))) return name;
  for (let n = 2; ; n += 1) {
    const suffix = ` (${String(n)})`;
    const candidate = `${name.slice(0, MAX_FOLDER_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
    if (!takenKeys.has(folderNameKey(candidate))) return candidate;
  }
}

/** `category` is only used for a top-level folder: a subfolder always takes its parent's. */
export const createFolderSchema = z.strictObject({
  name: folderNameSchema,
  parentId: objectIdSchema.nullable(),
  category: folderCategorySchema.default('custom'),
});
export type CreateFolderInput = z.infer<typeof createFolderSchema>;

export const renameFolderSchema = z.strictObject({ name: folderNameSchema });

/** `null` moves the folder to the top level. */
export const moveFolderSchema = z.strictObject({ parentId: objectIdSchema.nullable() });

/** One folder as the API returns it. The client builds the tree from the flat list. */
export const folderDtoSchema = z.strictObject({
  id: objectIdSchema,
  name: z.string(),
  category: folderCategorySchema,
  parentId: objectIdSchema.nullable(),
  /** Order among folders with the same parent, lowest first. */
  position: z.number(),
  createdAt: z.iso.datetime(),
});
export type FolderDto = z.infer<typeof folderDtoSchema>;

/** A deleted folder as the trash list shows it. Restoring it brings back everything deleted with it. */
export const trashedFolderDtoSchema = z.strictObject({
  id: objectIdSchema,
  name: z.string(),
  category: folderCategorySchema,
  /** Name of the folder it was in, or null for a top-level folder. */
  parentName: z.string().nullable(),
  trashedAt: z.iso.datetime(),
  /** Subfolders that come back with it. */
  subfolderCount: z.number().int(),
  /** Ids of everything deleted together, the folder itself first. The documents module joins on these. */
  batchIds: z.array(objectIdSchema),
});
export type TrashedFolderDto = z.infer<typeof trashedFolderDtoSchema>;
