'use client';

import { useSyncExternalStore } from 'react';

/**
 * Which folders are open in the tree. Shared by every page and kept for this browser tab, so going into a
 * folder and back does not close everything. Holds folder ids only, never names or document details.
 */
const KEY = 'filesvault:expanded-folders';
const EMPTY: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
let current: ReadonlySet<string> | null = null;

function read(): ReadonlySet<string> {
  if (current) return current;
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? '[]');
    current = new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    current = EMPTY; // storage blocked or damaged: start closed
  }
  return current;
}

function write(next: ReadonlySet<string>): void {
  current = next;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {
    // Storage blocked: the tree still works, it is just not remembered.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export function setExpanded(ids: string[], open: boolean): void {
  const next = new Set(read());
  for (const id of ids) {
    if (open) next.add(id);
    else next.delete(id);
  }
  write(next);
}

/** Call on sign-out. */
export function clearExpanded(): void {
  write(EMPTY);
}

export function useExpandedFolders(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
