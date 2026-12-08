import { useSyncExternalStore } from 'react';

// The shortlist lives in localStorage until profiles are saved in
// the database (GM-42). The two parse functions are pure so they can be tested; the store below
// is the only code that touches localStorage.
const SHORTLIST_KEY = 'ga.shortlist';
const MAX_SHORTLIST = 20; // the API refuses more than 20 ids

// localStorage is user-editable text, so never trust it: anything odd becomes "nothing saved".
export function parseShortlist(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const ids = value.filter((v): v is string => typeof v === 'string');
    return [...new Set(ids)].slice(0, MAX_SHORTLIST);
  } catch {
    return [];
  }
}

// Pure list rules, so they can be tested without a browser. `added` is false only when the
// list is full; adding an id that is already there is fine and changes nothing.
export function addToShortlist(
  ids: string[],
  id: string,
): { ids: string[]; added: boolean } {
  if (ids.includes(id)) return { ids, added: true };
  if (ids.length >= MAX_SHORTLIST) return { ids, added: false };
  return { ids: [...ids, id], added: true };
}

export function removeFromShortlist(ids: string[], id: string): string[] {
  return ids.filter((i) => i !== id);
}

// What a `storage` event (another tab wrote) means for us: null means "not our key, ignore";
// otherwise the new list. A cleared storage (key null) is an empty list.
export function shortlistFromStorageEvent(
  key: string | null,
  newValue: string | null,
): string[] | null {
  if (key !== null && key !== SHORTLIST_KEY) return null;
  return key === null ? [] : parseShortlist(newValue);
}

// useSyncExternalStore needs a stable snapshot: the same value until something changes.
// So we keep the parsed values here and only refresh them when we write.
let shortlist = parseShortlist(readStorage(SHORTLIST_KEY));
const listeners = new Set<() => void>();

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked (private mode): the app still works, nothing is saved
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // ignore, same reason as above
  }
}

function emit() {
  listeners.forEach((listener) => listener());
}

// The browser fires `storage` in the OTHER tabs when one tab writes. Without this, an older
// tab keeps showing its stale list and its next click would save that stale list over ours.
function onStorage(event: StorageEvent) {
  const next = shortlistFromStorageEvent(event.key, event.newValue);
  if (next === null) return;
  shortlist = next;
  emit();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    // Nobody was listening (e.g. the profile page), so another tab may have changed the list
    // meanwhile. Catch up, but keep the same array when nothing changed (a new array would
    // make pages that depend on it fetch again).
    const saved = parseShortlist(readStorage(SHORTLIST_KEY));
    if (saved.join(',') !== shortlist.join(',')) shortlist = saved;
    window.addEventListener('storage', onStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

export function setShortlist(ids: string[]) {
  shortlist = ids;
  writeStorage(SHORTLIST_KEY, JSON.stringify(ids));
  emit();
}

export function useShortlist() {
  const ids = useSyncExternalStore(subscribe, () => shortlist);
  return {
    ids,
    has: (id: string) => ids.includes(id),
    // add, remove and clear start from the store's current list (`shortlist`), not from `ids`,
    // which is only what this component saw when it last rendered.
    // Returns false when the list is full, so the button can say why nothing happened.
    add: (id: string) => {
      const result = addToShortlist(shortlist, id);
      if (result.ids !== shortlist) setShortlist(result.ids);
      return result.added;
    },
    remove: (id: string) => setShortlist(removeFromShortlist(shortlist, id)),
    clear: () => setShortlist([]),
  };
}

export { MAX_SHORTLIST };
