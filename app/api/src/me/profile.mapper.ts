import {
  GraduationStatus,
  Intake,
  YesNoUnknown,
} from '../generated/prisma/client';
import type { ProfileBody } from '../profile/dto/profile.body';

// GM-42. Turns a validated profile (what the form and the API talk in) into a database row and
// back. Pure functions, no database and no Nest, so a round trip is easy to test.
//
// Real columns hold the answers the matching engine reads (degree, field, grade, ...). The two
// language certificates and the preferences are display-only detail, so they live in JSON
// (project rule). A missing answer is stored as null and comes back as a missing key: "not
// answered" is never turned into a guess like "unknown".

export interface StoredCertificate {
  test: string;
  score?: number;
  cefr?: string;
}

// Same shape as `Profile` in app/web/src/api/client.ts.
export interface StoredProfile {
  degree?: string;
  fieldCategory?: string;
  field?: string;
  university?: string;
  graduationStatus?: GraduationStatus;
  graduationDate?: string; // YYYY-MM-DD
  gradingSystem?: string;
  gpa?: number;
  minPassGrade?: number;
  english?: StoredCertificate;
  taughtInEnglish?: YesNoUnknown;
  german?: StoredCertificate;
  greStatus?: YesNoUnknown;
  targetIntake?: Intake;
  preferences?: { languageOfInstruction?: string };
}

// The columns of one profile, as we write them. Every key is always present, so a save REPLACES
// the whole profile (an answer the student removed is cleared, not left behind).
export interface ProfileData {
  degree: string | null;
  fieldCategory: string | null;
  field: string | null;
  university: string | null;
  graduationStatus: GraduationStatus | null;
  graduationDate: Date | null;
  gradingSystem: string | null;
  gpa: number | null;
  minPassGrade: number | null;
  certificates: Record<string, StoredCertificate>;
  taughtInEnglish: YesNoUnknown | null;
  greStatus: YesNoUnknown | null;
  targetIntake: Intake | null;
  preferences: { languageOfInstruction?: string };
}

// What we read back. Prisma gives Decimal objects for gpa and minPassGrade; Number() turns them
// (and plain numbers) into numbers.
export interface ProfileRow {
  degree: string | null;
  fieldCategory: string | null;
  field: string | null;
  university: string | null;
  graduationStatus: GraduationStatus | null;
  graduationDate: Date | null;
  gradingSystem: string | null;
  gpa: { toString(): string } | number | null;
  minPassGrade: { toString(): string } | number | null;
  certificates: unknown;
  taughtInEnglish: YesNoUnknown | null;
  greStatus: YesNoUnknown | null;
  targetIntake: Intake | null;
  preferences: unknown;
}

const orNull = <T>(value: T | undefined): T | null => value ?? null;

function certificate(
  cert: { test: string; score?: number; cefr?: string } | undefined,
): StoredCertificate | undefined {
  if (!cert) return undefined;
  const out: StoredCertificate = { test: cert.test };
  if (cert.score !== undefined) out.score = cert.score;
  if (cert.cefr !== undefined) out.cefr = cert.cefr;
  return out;
}

export function profileToData(body: ProfileBody): ProfileData {
  const certificates: Record<string, StoredCertificate> = {};
  const english = certificate(body.english);
  const german = certificate(body.german);
  if (english) certificates.english = english;
  if (german) certificates.german = german;

  const preferences: { languageOfInstruction?: string } = {};
  if (body.preferences?.languageOfInstruction !== undefined) {
    preferences.languageOfInstruction = body.preferences.languageOfInstruction;
  }

  return {
    degree: orNull(body.degree),
    fieldCategory: orNull(body.fieldCategory),
    field: orNull(body.field),
    university: orNull(body.university),
    graduationStatus: orNull(body.graduationStatus),
    // The API already checked the shape (YYYY-MM-DD). UTC midnight, so the date never shifts
    // with the server's time zone.
    graduationDate: body.graduationDate
      ? new Date(`${body.graduationDate}T00:00:00.000Z`)
      : null,
    gradingSystem: orNull(body.gradingSystem),
    gpa: orNull(body.gpa),
    minPassGrade: orNull(body.minPassGrade),
    certificates,
    taughtInEnglish: orNull(body.taughtInEnglish),
    greStatus: orNull(body.greStatus),
    targetIntake: orNull(body.targetIntake),
    preferences,
  };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// The JSON column is only ever written by profileToData, but read it defensively anyway: a
// wrong-typed value becomes "not answered" instead of a crash.
function readCertificate(value: unknown): StoredCertificate | undefined {
  if (!isObject(value) || typeof value.test !== 'string') return undefined;
  const out: StoredCertificate = { test: value.test };
  if (typeof value.score === 'number') out.score = value.score;
  if (typeof value.cefr === 'string') out.cefr = value.cefr;
  return out;
}

export function rowToProfile(row: ProfileRow): StoredProfile {
  const profile: StoredProfile = {};
  if (row.degree !== null) profile.degree = row.degree;
  if (row.fieldCategory !== null) profile.fieldCategory = row.fieldCategory;
  if (row.field !== null) profile.field = row.field;
  if (row.university !== null) profile.university = row.university;
  if (row.graduationStatus !== null) {
    profile.graduationStatus = row.graduationStatus;
  }
  if (row.graduationDate !== null) {
    profile.graduationDate = row.graduationDate.toISOString().slice(0, 10);
  }
  if (row.gradingSystem !== null) profile.gradingSystem = row.gradingSystem;
  if (row.gpa !== null) profile.gpa = Number(row.gpa);
  if (row.minPassGrade !== null)
    profile.minPassGrade = Number(row.minPassGrade);

  const certs = isObject(row.certificates) ? row.certificates : {};
  const english = readCertificate(certs.english);
  const german = readCertificate(certs.german);
  if (english) profile.english = english;
  if (german) profile.german = german;

  if (row.taughtInEnglish !== null) {
    profile.taughtInEnglish = row.taughtInEnglish;
  }
  if (row.greStatus !== null) profile.greStatus = row.greStatus;
  if (row.targetIntake !== null) profile.targetIntake = row.targetIntake;

  const prefs = isObject(row.preferences) ? row.preferences : {};
  if (typeof prefs.languageOfInstruction === 'string') {
    profile.preferences = {
      languageOfInstruction: prefs.languageOfInstruction,
    };
  }
  return profile;
}
