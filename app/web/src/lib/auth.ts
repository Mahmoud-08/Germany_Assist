import { useSyncExternalStore } from 'react';
import {
  logout as logoutRequest,
  refreshSession,
  type AuthUser,
  type LoginResponse,
} from '../api/client';

// Who is logged in (GM-41). Kept in memory only, never in localStorage: the access token is a
// login, and anything in localStorage can be read by any script that ends up on the page.
// A reload empties memory, so on start we ask the API (POST /auth/refresh): the httpOnly refresh
// cookie, which the page can't read but the browser still sends, gets a fresh access token back.
//
// "loading" = we haven't heard back yet; the header shows nothing rather than flashing "Log in".
export type AuthState =
  | { status: 'loading' }
  | { status: 'out' }
  | { status: 'in'; user: AuthUser; accessToken: string };

let state: AuthState = { status: 'loading' };
const listeners = new Set<() => void>();

function setState(next: AuthState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function getAuth(): AuthState {
  return state;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// For code outside React that must react to a login or logout (the profile and checklist stores
// load and empty themselves this way, see account.ts).
export const subscribeAuth = subscribe;

// Same pattern as the shortlist store: React re-renders every component using it when it changes.
export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, getAuth);
}

// After register, login or Google: the API answered with a token and the user.
export function signedIn({ accessToken, user }: LoginResponse) {
  setState({ status: 'in', user, accessToken });
}

// After the server ended this login (log out everywhere, delete account): forget it here too.
// The profile and checklist stores empty themselves when they see the change (see account.ts).
export function signedOut() {
  setState({ status: 'out' });
}

// The username changed on the account page: same login, new name in the header.
export function updateUser(user: AuthUser) {
  if (state.status === 'in') setState({ ...state, user });
}

// One refresh at a time. React's StrictMode runs start-up effects twice, and two failed calls at
// once (say both see a 401) would just repeat work: everyone waiting gets the same answer.
let refreshing: Promise<boolean> | null = null;

// True if we are logged in afterwards. A network error counts as logged out for now: the cookie
// is still there, so the next reload tries again.
export function refresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = refreshSession()
      .then((result) => {
        if (result) signedIn(result);
        else setState({ status: 'out' });
        return result !== null;
      })
      .catch(() => {
        setState({ status: 'out' });
        return false;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

// Where to go after logging in: the page the user came from (router state `from`), else /profile.
// Only a path on THIS site: "//evil.com" or "https://..." would turn our login page into a
// springboard to another site (an "open redirect"), so anything else falls back to /profile.
export function nextPath(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
    ? from
    : '/profile';
}

// Called once when the app starts (main.tsx).
export const restoreSession = refresh;

export async function logOut(): Promise<void> {
  try {
    await logoutRequest(); // the server deletes the session and clears the cookie
  } finally {
    setState({ status: 'out' }); // logged out here even if the server couldn't be reached
  }
}

// fetch for routes that need a login (the profile and shortlist will use it in GM-42).
// Adds "Authorization: Bearer <token>". On a 401 (token expired after 15 minutes) it refreshes
// once and sends the request again; if the refresh fails too, the 401 goes back to the caller.
export async function authFetch(
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const send = () => {
    const headers = new Headers(init.headers);
    if (state.status === 'in') {
      headers.set('Authorization', `Bearer ${state.accessToken}`);
    }
    return fetch(url, { ...init, headers });
  };

  const first = await send();
  if (first.status !== 401) return first;
  if (!(await refresh())) return first;
  return send();
}
