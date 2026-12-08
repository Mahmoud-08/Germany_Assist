import { useSyncExternalStore } from 'react';
import type { Profile } from '../api/client';

// The profile lives in localStorage until accounts exist (Sprint 6). Same pattern as
// shortlist.ts: pure functions that can be tested, and one small store that touches storage.
//
// Two shapes on purpose. `Profile` is what the API understands (numbers, nested tests).
// `ProfileForm` is what the inputs hold: only strings, "" meaning "not answered".
const PROFILE_KEY = 'ga.profile';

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

// localStorage is user-editable text, so never trust it. We rebuild the profile through the
// form shape: anything of the wrong type becomes "not answered". Whether a value is VALID
// (score range, date vs status) is the API's job, not ours.
export function parseProfile(raw: string | null): Profile {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return {};
    }
    return formToProfile(profileToForm(value as Profile));
  } catch {
    return {};
  }
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(PROFILE_KEY);
  } catch {
    return null; // storage blocked (private mode): the app still works, nothing is saved
  }
}

function writeStorage(value: string | null) {
  try {
    if (value === null) localStorage.removeItem(PROFILE_KEY);
    else localStorage.setItem(PROFILE_KEY, value);
  } catch {
    // ignore, same reason as above
  }
}

// useSyncExternalStore needs a stable snapshot: the same object until something changes.
let profile = parseProfile(readStorage());
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setProfile(next: Profile) {
  profile = next;
  writeStorage(JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

export function clearProfile() {
  profile = {};
  writeStorage(null);
  listeners.forEach((listener) => listener());
}

export function useProfile() {
  return useSyncExternalStore(subscribe, () => profile);
}
