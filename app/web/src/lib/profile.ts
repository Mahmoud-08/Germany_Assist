import { useSyncExternalStore } from 'react';
import { clearMyProfile, getMyProfile, saveMyProfile } from '../api/account';
import type { Profile } from '../api/client';

// The profile of the signed-in account (GM-42). It lives in the database and is loaded after login;
// this file keeps the loaded copy in memory so pages can read it. Nothing is written to the
// browser's storage, so one account can never see another's profile, even in the same browser.
//
// Two shapes on purpose. `Profile` is what the API understands (numbers, nested tests).
// `ProfileForm` is what the inputs hold: only strings, "" meaning "not answered".

export interface ProfileForm {
  degree: string;
  fieldCategory: string;
  field: string;
  university: string;
  graduationStatus: string;
  graduationDate: string;
  gradingSystem: string;
  gpa: string;
  minPassGrade: string;
  englishTest: string;
  englishScore: string;
  englishCefr: string;
  taughtInEnglish: string;
  germanTest: string;
  germanScore: string;
  germanCefr: string;
  greStatus: string;
  targetIntake: string;
  languageOfInstruction: string;
}

export const EMPTY_FORM: ProfileForm = {
  degree: '',
  fieldCategory: '',
  field: '',
  university: '',
  graduationStatus: '',
  graduationDate: '',
  gradingSystem: '',
  gpa: '',
  minPassGrade: '',
  englishTest: '',
  englishScore: '',
  englishCefr: '',
  taughtInEnglish: '',
  germanTest: '',
  germanScore: '',
  germanCefr: '',
  greStatus: '',
  targetIntake: '',
  languageOfInstruction: '',
};

// Form -> API. An unanswered field is left out (never sent as a guess). A score or level
// without a test is dropped: the form keeps those inputs disabled until a test is chosen.
export function formToProfile(form: ProfileForm): Profile {
  const profile: Record<string, unknown> = {};
  const text = (key: keyof ProfileForm) => {
    const value = form[key].trim();
    return value === '' ? undefined : value;
  };
  const number = (value: string) => {
    if (value.trim() === '') return undefined;
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
  };
  const certificate = (test: string, score: string, cefr: string) =>
    test === ''
      ? undefined
      : { test, score: number(score), cefr: cefr === '' ? undefined : cefr };

  const parts: Record<string, unknown> = {
    degree: text('degree'),
    fieldCategory: text('fieldCategory'),
    field: text('field'),
    university: text('university'),
    graduationStatus: text('graduationStatus'),
    graduationDate: text('graduationDate'),
    gradingSystem: text('gradingSystem'),
    gpa: number(form.gpa),
    minPassGrade: number(form.minPassGrade),
    english: certificate(form.englishTest, form.englishScore, form.englishCefr),
    taughtInEnglish: text('taughtInEnglish'),
    german: certificate(form.germanTest, form.germanScore, form.germanCefr),
    greStatus: text('greStatus'),
    targetIntake: text('targetIntake'),
    preferences:
      form.languageOfInstruction === ''
        ? undefined
        : { languageOfInstruction: form.languageOfInstruction },
  };
  for (const [key, value] of Object.entries(parts)) {
    if (value !== undefined) profile[key] = value;
  }
  // JSON.stringify drops the undefined score/cefr inside a certificate by itself.
  return profile as Profile;
}

// API shape -> form, to fill the inputs from what was saved.
export function profileToForm(profile: Profile): ProfileForm {
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const num = (v: unknown) => (typeof v === 'number' ? String(v) : '');
  return {
    degree: str(profile.degree),
    fieldCategory: str(profile.fieldCategory),
    field: str(profile.field),
    university: str(profile.university),
    graduationStatus: str(profile.graduationStatus),
    graduationDate: str(profile.graduationDate),
    gradingSystem: str(profile.gradingSystem),
    gpa: num(profile.gpa),
    minPassGrade: num(profile.minPassGrade),
    englishTest: str(profile.english?.test),
    englishScore: num(profile.english?.score),
    englishCefr: str(profile.english?.cefr),
    taughtInEnglish: str(profile.taughtInEnglish),
    germanTest: str(profile.german?.test),
    germanScore: num(profile.german?.score),
    germanCefr: str(profile.german?.cefr),
    greStatus: str(profile.greStatus),
    targetIntake: str(profile.targetIntake),
    languageOfInstruction: str(profile.preferences?.languageOfInstruction),
  };
}

// idle = nobody is logged in; loading = fetching after login; ready = `profile` is the saved one
// (an empty object for an account that has not saved anything yet); error = the fetch failed.
export interface ProfileState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  profile: Profile;
  error: string | null;
}

const IDLE: ProfileState = { status: 'idle', profile: {}, error: null };

// useSyncExternalStore needs a stable snapshot: the same object until something changes.
let state: ProfileState = IDLE;
const listeners = new Set<() => void>();

function set(next: ProfileState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Every load, reset and save bumps this. An answer that arrives after a newer one started (the
// user logged out, or another account logged in) is thrown away, so a slow response can never
// put the previous account's profile on screen.
let generation = 0;

// Called after login, and by the page's Retry button.
export function loadProfile() {
  const mine = ++generation;
  set({ status: 'loading', profile: {}, error: null });
  getMyProfile()
    .then((profile) => {
      if (mine === generation) set({ status: 'ready', profile, error: null });
    })
    .catch((e: unknown) => {
      if (mine !== generation) return;
      set({
        status: 'error',
        profile: {},
        error: e instanceof Error ? e.message : String(e),
      });
    });
}

// Called on logout: forget everything.
export function resetProfile() {
  generation++;
  set(IDLE);
}

// Saves, then shows what the API stored. A profile the API refuses throws and the saved one
// stays as it was (same rule as before accounts: validate first, replace second).
export async function saveProfile(profile: Profile): Promise<Profile> {
  const mine = ++generation;
  const stored = await saveMyProfile(profile);
  if (mine === generation) set({ status: 'ready', profile: stored, error: null });
  return stored;
}

export async function clearProfile(): Promise<void> {
  const mine = ++generation;
  await clearMyProfile();
  if (mine === generation) set({ status: 'ready', profile: {}, error: null });
}

export function getProfileState(): ProfileState {
  return state;
}

export function useProfile(): ProfileState {
  return useSyncExternalStore(subscribe, () => state);
}
