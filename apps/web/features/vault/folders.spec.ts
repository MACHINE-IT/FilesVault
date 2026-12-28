import { MAX_FOLDER_DEPTH } from '@filesvault/shared';
import { describe, expect, it } from 'vitest';
import { canHaveSubfolder, childrenOf, depthOf, droppedMetadataKeys, flattenTree, heightOf, moveBlocker, pathTo, subtreeIds } from './folders';
import type { VaultFolder } from './types';

function folder(id: string, parentId: string | null, position = 1): VaultFolder {
  return { id, name: id, category: 'medical', parentId, position, documentCount: 0, subfolderCount: 0 };
}

const tree = [folder('a', null), folder('b', 'a'), folder('c', 'b'), folder('z', null, 2)];
/** n0 > n1 > n2 ... */
const chain = (length: number) => Array.from({ length }, (_, i) => folder(`n${i}`, i === 0 ? null : `n${i - 1}`));

describe('folder tree helpers', () => {
  it('finds the path, depth and subtree', () => {
    expect(pathTo(tree, 'c').map((f) => f.id)).toEqual(['a', 'b', 'c']);
    expect(depthOf(tree, 'c')).toBe(3);
    expect(subtreeIds(tree, 'a').sort()).toEqual(['a', 'b', 'c']);
    expect(pathTo(tree, 'missing')).toEqual([]);
  });

  it('stops nesting at the maximum depth', () => {
    const deep = chain(MAX_FOLDER_DEPTH);
    expect(canHaveSubfolder(deep, `n${MAX_FOLDER_DEPTH - 2}`)).toBe(true);
    expect(canHaveSubfolder(deep, `n${MAX_FOLDER_DEPTH - 1}`)).toBe(false);
  });

  it('lists children in the order they were added, not by name, and flattens in tree order', () => {
    const added = [folder('zebra', null, 1), folder('apple', null, 2), folder('mango', 'zebra', 1)];
    expect(childrenOf([...added].reverse(), null).map((f) => f.id)).toEqual(['zebra', 'apple']);
    expect(flattenTree(added).map(({ folder: f, depth }) => `${depth}:${f.id}`)).toEqual(['0:zebra', '1:mango', '0:apple']);
  });

  it('says why a folder cannot move somewhere', () => {
    expect(heightOf(tree, 'a')).toBe(3);
    expect(moveBlocker(tree, 'b', 'a')).toBe('current');
    expect(moveBlocker(tree, 'z', null)).toBe('current');
    expect(moveBlocker(tree, 'a', 'c')).toBe('inside');
    expect(moveBlocker(tree, 'b', 'z')).toBeNull();
    const deep = [...chain(MAX_FOLDER_DEPTH - 1), folder('x', null, 2), folder('y', 'x')];
    expect(moveBlocker(deep, 'x', `n${MAX_FOLDER_DEPTH - 2}`)).toBe('depth');
    expect(moveBlocker(deep, 'y', `n${MAX_FOLDER_DEPTH - 2}`)).toBeNull();
  });

  it('does not loop forever on a cycle', () => {
    const cyclic = [folder('x', 'y'), folder('y', 'x')];
    expect(pathTo(cyclic, 'x')).toHaveLength(2);
    expect(subtreeIds(cyclic, 'x')).toHaveLength(2);
  });
});

describe('droppedMetadataKeys', () => {
  it('lists only the filled fields the target category does not use', () => {
    expect(droppedMetadataKeys({ policyNumber: 'P1', provider: 'X' }, 'insurance')).toEqual([]);
    expect(droppedMetadataKeys({ policyNumber: 'P1', provider: 'X' }, 'medical').sort()).toEqual(['policyNumber', 'provider']);
    expect(droppedMetadataKeys({ policyNumber: '' }, 'medical')).toEqual([]);
  });
});
