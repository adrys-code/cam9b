import { useSyncExternalStore } from 'react';

import { listSections } from './api';
import { parseSectionRow, type SectionRow } from './model';

/** localStorage key of the last saved sections, so a returning visitor sees them at once. */
export const SECTIONS_CACHE_KEY = 'cam9b.sections';

type Rows = ReadonlyMap<string, SectionRow>;
const EMPTY: Rows = new Map();

let rows: Rows = EMPTY;
const listeners = new Set<() => void>();

function set(next: Rows) {
  rows = next;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * The saved row of a section, or null. Empty on the server and on the first client render, so
 * the pre-rendered HTML (which ships the defaults) hydrates cleanly; `startSections` fills it in.
 */
export function useSectionRow(address: string): SectionRow | null {
  const all = useSyncExternalStore(subscribe, () => rows, () => EMPTY);
  return all.get(address) ?? null;
}

const toMap = (list: SectionRow[]): Rows => new Map(list.map((r) => [r.address, r]));

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Rows remembered from the last visit. */
export function readCache(): SectionRow[] {
  try {
    const raw = storage()?.getItem(SECTIONS_CACHE_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.map(parseSectionRow).filter((r): r is SectionRow => !!r) : [];
  } catch {
    return [];
  }
}

function writeCache(list: SectionRow[]) {
  try {
    storage()?.setItem(SECTIONS_CACHE_KEY, JSON.stringify(list));
  } catch {
    // private mode or full: the next visit just fetches again
  }
}

/** Replaces every row (the fetched table is the truth: a deleted row disappears from the cache too). */
export function replaceSections(list: SectionRow[]) {
  set(toMap(list));
  writeCache(list);
}

/** One section saved (row) or restored (null) by the admin. */
export function putSection(address: string, row: SectionRow | null) {
  const next = new Map(rows);
  if (row) next.set(address, row);
  else next.delete(address);
  replaceSections([...next.values()]);
}

/** Applies the cached rows, then fetches the table once. Call after hydration. */
export async function startSections(): Promise<void> {
  const cached = readCache();
  if (cached.length > 0) set(toMap(cached));
  try {
    replaceSections(await listSections());
  } catch {
    // offline or Supabase down: keep the cache (or the defaults)
  }
}

/** Tests only. */
export function resetSectionsStore() {
  rows = EMPTY;
}
