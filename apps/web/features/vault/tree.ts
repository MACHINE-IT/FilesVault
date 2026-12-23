import { childrenOf } from './folders';
import type { VaultDocument, VaultFolder } from './types';

export interface TreeNode {
  folder: VaultFolder;
  children: TreeNode[];
  /** Documents directly in this folder. */
  documents: VaultDocument[];
  /** Documents in this folder and everything under it. */
  totalDocuments: number;
}

export interface Branch {
  children: TreeNode[];
  documents: VaultDocument[];
}

export interface TreeFilter {
  /** Matches folder names and, through `matches`, documents. Lower case. */
  q: string;
  matches: (doc: VaultDocument) => boolean;
  /** False when a document-only filter (tag, expiry) is on: a folder name alone is then not a match. */
  folderNamesCount: boolean;
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

/**
 * Builds the branch under `rootId` (null for everything). Folders keep their stored order; documents keep
 * the order they arrive in, so sort them first.
 */
export function buildBranch(folders: VaultFolder[], documents: VaultDocument[], rootId: string | null): Branch {
  const docsByFolder = groupBy(documents, (d) => d.folderId);
  const foldersByParent = groupBy(folders, (f) => f.parentId);
  const build = (folder: VaultFolder): TreeNode => {
    const children = childrenOf(foldersByParent.get(folder.id) ?? [], folder.id).map(build);
    const own = docsByFolder.get(folder.id) ?? [];
    return { folder, children, documents: own, totalDocuments: own.length + children.reduce((sum, c) => sum + c.totalDocuments, 0) };
  };
  return {
    children: childrenOf(foldersByParent.get(rootId) ?? [], rootId).map(build),
    documents: rootId === null ? [] : (docsByFolder.get(rootId) ?? []),
  };
}

export interface FilteredBranch extends Branch {
  /** Folders to show open, because a match is inside them. */
  open: Set<string>;
  folderMatches: number;
  documentMatches: number;
}

/**
 * Keeps matches and the folders that lead to them, so a result is always shown in its place.
 * A folder whose own name matches keeps everything inside it.
 */
export function filterBranch(branch: Branch, filter: TreeFilter): FilteredBranch {
  const open = new Set<string>();
  let folderMatches = 0;
  let documentMatches = 0;
  const visit = (node: TreeNode): TreeNode | null => {
    const nameMatches = filter.folderNamesCount && filter.q !== '' && node.folder.name.toLowerCase().includes(filter.q);
    const children = node.children.map(visit).filter((c) => c !== null);
    const documents = node.documents.filter(filter.matches);
    documentMatches += documents.length;
    if (children.length > 0 || documents.length > 0) open.add(node.folder.id);
    if (nameMatches) {
      folderMatches += 1;
      return node;
    }
    return children.length > 0 || documents.length > 0 ? { ...node, children, documents } : null;
  };
  const children = branch.children.map(visit).filter((c) => c !== null);
  const documents = branch.documents.filter(filter.matches);
  documentMatches += documents.length;
  return { children, documents, open, folderMatches, documentMatches };
}

export function allFolderIds(branch: Pick<Branch, 'children'>): string[] {
  return branch.children.flatMap((n) => [n.folder.id, ...allFolderIds(n)]);
}
