import { useSyncExternalStore } from 'react';
import { getMyProgress, markMyStepDone, unmarkMyStep } from '../api/account';

// The checklist steps the signed-in account has ticked (GM-43), by step key. They live in the
// database; this file keeps a copy in memory for the pages, the same way `shortlist.ts` does.
// Nothing is written to the browser's storage, so one account never sees another's ticks.

// Pure list rules, so they can be tested without a browser. Ticking a ticked step changes nothing.
export function tick(keys: string[], key: string): string[] {
  return keys.includes(key) ? keys : [...keys, key];
}

export function untick(keys: string[], key: string): string[] {
  return keys.filter((k) => k !== key);
}

// idle = nobody is logged in; loading = fetching after login; ready = `keys` is the saved list.
export interface ProgressState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  keys: string[];
  // Shown on the checklist when saving a tick failed (the list is put back as the server has it).
  error: string | null;
}

const IDLE: ProgressState = { status: 'idle', keys: [], error: null };

// useSyncExternalStore needs a stable snapshot: the same object until something changes.
let state: ProgressState = IDLE;
const listeners = new Set<() => void>();

function set(next: ProgressState) {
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
export function loadProgress(keepError = false) {
  const mine = ++generation;
  if (state.status !== 'ready') {
    set({ status: 'loading', keys: [], error: null });
  }
  getMyProgress()
    .then(({ stepKeys }) => {
      if (mine === generation) {
        set({
          status: 'ready',
          keys: stepKeys,
          error: keepError ? state.error : null,
        });
      }
    })
    .catch((e: unknown) => {
      if (mine === generation) {
        set({ status: 'error', keys: [], error: errorText(e) });
      }
    });
}

// Called on logout: forget everything.
export function resetProgress() {
  generation++;
  set(IDLE);
}

// A change shows at once (optimistic) and is sent in the background. If the server refuses or
// cannot be reached, we show its message and reload the real list, so the screen never keeps a
// tick that was not saved.
function change(next: string[], send: () => Promise<unknown>) {
  const mine = generation;
  set({ ...state, keys: next, error: null });
  send().catch((e: unknown) => {
    if (mine !== generation) return; // logged out meanwhile: nothing to put right
    set({ ...state, error: errorText(e) });
    loadProgress(true);
  });
}

export function getProgressState(): ProgressState {
  return state;
}

// Both start from the store's current list, not from what a component saw when it last rendered.
export function markDone(key: string) {
  const next = tick(state.keys, key);
  if (next !== state.keys) change(next, () => markMyStepDone(key));
}

export function markNotDone(key: string) {
  if (!state.keys.includes(key)) return;
  change(untick(state.keys, key), () => unmarkMyStep(key));
}

export function useProgress() {
  const current = useSyncExternalStore(subscribe, () => state);
  return {
    status: current.status,
    keys: current.keys,
    error: current.error,
    isDone: (key: string) => current.keys.includes(key),
    toggle: (key: string) =>
      current.keys.includes(key) ? markNotDone(key) : markDone(key),
    reload: () => loadProgress(),
  };
}
