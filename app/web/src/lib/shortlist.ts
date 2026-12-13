import { useSyncExternalStore } from 'react';
import {
  addToMyShortlist,
  clearMyShortlist,
  getMyShortlist,
  removeFromMyShortlist,
} from '../api/account';

// The checklist (shortlisted programs) of the signed-in account (GM-42). It lives in the database;
// this file keeps a copy in memory for the pages. Nothing is written to the browser's storage, so
// one account can never see another's checklist in the same browser.
// Same limit as the API (it answers 409 when the list is full).
const MAX_SHORTLIST = 20;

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

// idle = nobody is logged in; loading = fetching after login; ready = `ids` is the saved list.
export interface ShortlistState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  ids: string[];
  // Shown by the button when saving a change failed (the list is put back as the server has it).
  error: string | null;
}

const IDLE: ShortlistState = { status: 'idle', ids: [], error: null };

// useSyncExternalStore needs a stable snapshot: the same object until something changes.
let state: ShortlistState = IDLE;
const listeners = new Set<() => void>();

function set(next: ShortlistState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Every load and reset bumps this: an answer from before a logout or a newer load is thrown away.
let generation = 0;

function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

// Called after login, by the page's Retry button, and to put the list right after a failed change
// (`keepError`: that reload must not wipe the message that says why the change failed).
export function loadShortlist(keepError = false) {
  const mine = ++generation;
  if (state.status !== 'ready') {
    set({ status: 'loading', ids: [], error: null });
  }
  getMyShortlist()
    .then(({ programIds }) => {
      if (mine === generation) {
        set({
          status: 'ready',
          ids: programIds,
          error: keepError ? state.error : null,
        });
      }
    })
    .catch((e: unknown) => {
      if (mine === generation) {
        set({ status: 'error', ids: [], error: errorText(e) });
      }
    });
}

// Called on logout: forget everything.
export function resetShortlist() {
  generation++;
  set(IDLE);
}

// A change shows at once (optimistic) and is sent in the background. If the server refuses or
// cannot be reached, we show its message and reload the real list, so the screen never keeps a
// change that was not saved.
function change(next: string[], send: () => Promise<unknown>) {
  const mine = generation;
  set({ ...state, ids: next, error: null });
  send().catch((e: unknown) => {
    if (mine !== generation) return; // logged out meanwhile: nothing to put right
    set({ ...state, error: errorText(e) });
    loadShortlist(true);
  });
}

export function getShortlistState(): ShortlistState {
  return state;
}

// add, remove and clear start from the store's current list (`state`), not from what a component
// saw when it last rendered.
// Returns false when the list is full, so the button can say why nothing happened.
export function addProgram(id: string): boolean {
  const result = addToShortlist(state.ids, id);
  if (result.ids !== state.ids) change(result.ids, () => addToMyShortlist(id));
  return result.added;
}

export function removeProgram(id: string) {
  change(removeFromShortlist(state.ids, id), () => removeFromMyShortlist(id));
}

export function clearShortlist() {
  change([], () => clearMyShortlist());
}

export function useShortlist() {
  const current = useSyncExternalStore(subscribe, () => state);
  return {
    status: current.status,
    ids: current.ids,
    error: current.error,
    has: (id: string) => current.ids.includes(id),
    add: addProgram,
    remove: removeProgram,
    clear: clearShortlist,
    reload: () => loadShortlist(),
  };
}

export { MAX_SHORTLIST };
