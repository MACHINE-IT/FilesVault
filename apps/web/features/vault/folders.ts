import { MAX_FOLDER_DEPTH, categoryMetadataSchemas, type FolderCategory } from '@filesvault/shared';
import type { VaultFolder } from './types';

/** Pure helpers over the flat folder list the API returns. They need only these fields. */
type Node = Pick<VaultFolder, 'id' | 'parentId'>;
type Ordered = Node & Pick<VaultFolder, 'position'>;

/** Display order: oldest first, like a comment thread. The id settles a tie the same way every time. */
export function byPosition(a: Ordered, b: Ordered): number {
  return a.position - b.position || (a.id < b.id ? -1 : 1);
}

export function childrenOf<T extends Ordered>(folders: T[], parentId: string | null): T[] {
  return folders.filter((f) => f.parentId === parentId).sort(byPosition);
}

/** Root first, the folder itself last. Empty when the id is unknown. */
export function pathTo<T extends Node>(folders: T[], id: string): T[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: T[] = [];
  const seen = new Set<string>(); // guards against a loop in bad data
  let current = byId.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path;
}

/** 1 for a top-level folder. */
export function depthOf(folders: Node[], id: string): number {
  return pathTo(folders, id).length;
}

export function canHaveSubfolder(folders: Node[], id: string): boolean {
  return depthOf(folders, id) < MAX_FOLDER_DEPTH;
}

/** The folder and everything under it, parents before children. */
export function subtreeIds(folders: Node[], id: string): string[] {
  const children = new Map<string, string[]>();
  for (const f of folders) {
    if (f.parentId) children.set(f.parentId, [...(children.get(f.parentId) ?? []), f.id]);
  }
  const ids = new Set([id]);
  for (const current of ids) for (const child of children.get(current) ?? []) ids.add(child);
  return [...ids];
}

/** How many levels the folder takes up, itself included: 1 when it has no subfolders. */
export function heightOf(folders: Node[], id: string): number {
  const inside = new Set(subtreeIds(folders, id));
  const top = depthOf(folders, id);
  return Math.max(1, ...folders.filter((f) => inside.has(f.id)).map((f) => depthOf(folders, f.id) - top + 1));
}

/** Folders in tree order with their depth (0 at the top), for pickers. */
export function flattenTree<T extends Ordered>(folders: T[]): { folder: T; depth: number }[] {
  const out: { folder: T; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const folder of childrenOf(folders, parentId)) {
      out.push({ folder, depth });
      walk(folder.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** Why this folder cannot go there, or null when it can. The server checks again. */
export function moveBlocker(folders: Node[], id: string, targetId: string | null): 'current' | 'inside' | 'depth' | null {
  const folder = folders.find((f) => f.id === id);
  if (folder?.parentId === targetId) return 'current';
  if (targetId && subtreeIds(folders, id).includes(targetId)) return 'inside';
  if ((targetId ? depthOf(folders, targetId) : 0) + heightOf(folders, id) > MAX_FOLDER_DEPTH) return 'depth';
  return null;
}

/** Metadata keys that would be lost when a document moves into a folder of another category. */
export function droppedMetadataKeys(metadata: Record<string, string>, target: FolderCategory): string[] {
  const allowed = new Set(Object.keys(categoryMetadataSchemas[target].shape));
  return Object.keys(metadata).filter((key) => !allowed.has(key) && metadata[key] !== '');
}
