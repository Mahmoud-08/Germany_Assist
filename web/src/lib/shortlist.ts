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

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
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
    // Returns false when the list is full, so the button can say why nothing happened.
    add: (id: string) => {
      if (ids.includes(id)) return true;
      if (ids.length >= MAX_SHORTLIST) return false;
      setShortlist([...ids, id]);
      return true;
    },
    remove: (id: string) => setShortlist(ids.filter((i) => i !== id)),
    clear: () => setShortlist([]),
  };
}

export { MAX_SHORTLIST };
