import { authFetch } from '../lib/auth';
import { readError, type AuthUser, type Profile } from './client';

// The signed-in user's own data (GM-42). Mirrors app/api/src/me/me.controller.ts. Every call goes
// through authFetch, which adds the login token (and refreshes it once if it just expired).
// A failed call throws; a 400 on save becomes a ValidationError with the messages per field.
const API_URL = import.meta.env.VITE_API_URL;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authFetch(`${API_URL}/me/${path}`, {
    credentials: 'include',
    ...init,
  });
  if (!response.ok) throw await readError(response);
  return response.status === 204 ? (undefined as T) : response.json();
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const getMyProfile = (signal?: AbortSignal) =>
  call<Profile>('profile', { signal });

// The API checks the profile with the same rules as /profile/validate and answers with what it
// stored. A refused profile throws and the stored one stays as it was.
export const saveMyProfile = (profile: Profile) =>
  call<Profile>('profile', json('PUT', profile));

export const clearMyProfile = () => call<void>('profile', { method: 'DELETE' });

interface ShortlistResponse {
  programIds: string[];
}

export const getMyShortlist = (signal?: AbortSignal) =>
  call<ShortlistResponse>('shortlist', { signal });

export const addToMyShortlist = (programId: string) =>
  call<ShortlistResponse>(`shortlist/${programId}`, { method: 'PUT' });

export const removeFromMyShortlist = (programId: string) =>
  call<ShortlistResponse>(`shortlist/${programId}`, { method: 'DELETE' });

export const clearMyShortlist = () =>
  call<ShortlistResponse>('shortlist', { method: 'DELETE' });

// Ticked checklist steps (GM-43), by step key. Mirrors the /me/progress routes.
interface ProgressResponse {
  stepKeys: string[];
}

export const getMyProgress = (signal?: AbortSignal) =>
  call<ProgressResponse>('progress', { signal });

export const markMyStepDone = (stepKey: string) =>
  call<ProgressResponse>(`progress/${encodeURIComponent(stepKey)}`, {
    method: 'PUT',
  });

export const unmarkMyStep = (stepKey: string) =>
  call<ProgressResponse>(`progress/${encodeURIComponent(stepKey)}`, {
    method: 'DELETE',
  });

// --- Account settings (GM-57): /auth routes that need a login -----------------------------------
// Same pattern as above, different prefix. A wrong current password comes back as a 400 with
// { fields }, so it shows under the right input; it is never a 401 (that would mean "logged out").
async function authCall<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authFetch(`${API_URL}/auth/${path}`, {
    credentials: 'include',
    ...init,
  });
  if (!response.ok) throw await readError(response);
  return response.status === 204 ? (undefined as T) : response.json();
}

export interface AccountInfo extends AuthUser {
  hasPassword: boolean;
  hasRecoveryCode: boolean;
}

export const getAccount = (signal?: AbortSignal) =>
  authCall<AccountInfo>('account', { signal });

export const changeUsername = (username: string) =>
  authCall<AuthUser>('change-username', json('POST', { username }));

export const changePassword = (currentPassword: string, newPassword: string) =>
  authCall<void>('change-password', json('POST', { currentPassword, newPassword }));

export const newRecoveryCode = (password: string) =>
  authCall<{ recoveryCode: string }>('recovery-code', json('POST', { password }));

export const logoutEverywhere = () => authCall<void>('logout-all', { method: 'POST' });

export const deleteAccount = (confirmUsername: string, password?: string) =>
  authCall<void>('delete-account', json('POST', { confirmUsername, password }));
