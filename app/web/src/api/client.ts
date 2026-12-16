const API_URL = import.meta.env.VITE_API_URL;

export interface HealthResponse {
  status: string;
}

export async function getHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_URL}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed: ${response.status}`);
  }
  return response.json();
}

// These types mirror `listSelect` in app/api/src/programs/programs.service.ts.
// If the API changes what a list card gets, change them together.
export type VerificationStatus = 'unverified' | 'verified';

export interface ProgramListItem {
  id: string;
  name: string;
  degreeType: string;
  areaOfStudy: string | null;
  category: string | null;
  specialties: string[];
  teachingLanguages: string[];
  studyModes: string[];
  startTerms: string[];
  durationSemesters: number | null;
  verificationStatus: VerificationStatus;
  university: { id: string; name: string; city: string; type: string };
  // Only confirmed admission tests (status yes) come back, so any entry means "has a test".
  requirements: Array<{ value: { kind?: string } | null }>;
}

export interface ProgramsPage {
  data: ProgramListItem[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

// The filters the API accepts on GET /programs. Empty ones are left out of the URL.
// Arrays are repeatable parameters: several values of one filter mean "any of them".
export interface ProgramFilters {
  category?: string;
  specialty?: string[];
  language?: string;
  intake?: string;
  type?: string;
  q?: string;
  page?: number;
}

export interface FilterOption {
  value: string;
  count: number;
}

export interface FilterOptions {
  categories: Array<FilterOption & { specialties: FilterOption[] }>;
  types: FilterOption[];
}

// A 400 from the API names the fields that are wrong: { "gpa": ["..."], "english.score": ["..."] }.
export class ValidationError extends Error {
  fields: Record<string, string[]>;
  constructor(message: string, fields: Record<string, string[]>) {
    super(message);
    this.fields = fields;
  }
}

export async function readError(response: Response): Promise<Error> {
  // Nest sends { message: string | string[] } on a 400. Show it as readable text.
  const body = await response.json().catch(() => null);
  const message = Array.isArray(body?.message)
    ? body.message.join(', ')
    : body?.message;
  const text = message ?? `Request failed: ${response.status}`;
  return body?.fields ? new ValidationError(text, body.fields) : new Error(text);
}

export async function getFilterOptions(
  signal?: AbortSignal,
): Promise<FilterOptions> {
  const response = await fetch(`${API_URL}/programs/filters`, { signal });
  if (!response.ok) throw await readError(response);
  return response.json();
}

// These types mirror `detailSelect` in app/api/src/programs/programs.service.ts.
// JSON has no Decimal or Date type, so `amount` and the dates arrive as strings.
export interface SourceInfo {
  url: string;
  quote: string;
  fetchedAt: string;
}

export type YesNoUnknown = 'yes' | 'no' | 'unknown';
export type ApplicantGroup = 'eu' | 'non_eu' | 'all';

export interface Fee {
  id: string;
  kind: 'tuition' | 'semester_contribution' | 'application_fee' | 'other';
  amount: string | null;
  currency: string | null;
  isApproximate: boolean;
  applicantGroup: ApplicantGroup;
  per: 'semester' | 'year' | 'once' | null;
  validFor: string | null;
  status: YesNoUnknown;
  lastVerifiedAt: string | null;
  source: SourceInfo;
}

export interface Requirement {
  id: string;
  type:
    | 'english_level'
    | 'german_level'
    | 'academic_background'
    | 'gpa'
    | 'gre'
    | 'admission_test'
    | 'other';
  value: Record<string, unknown> | null;
  status: YesNoUnknown;
  isCheckable: boolean;
  lastVerifiedAt: string | null;
  source: SourceInfo;
}

export interface Deadline {
  id: string;
  intake: 'winter' | 'summer';
  applicantGroup: ApplicantGroup;
  opensMonth: number | null;
  opensDay: number | null;
  closesMonth: number | null;
  closesDay: number | null;
  applicationRoute: 'uni_assist' | 'direct' | 'unknown';
  applicationUrl: string | null;
  source: SourceInfo;
}

export interface ProgramDetail {
  id: string;
  daadRef: string | null;
  // GM-28d: when DAAD stopped listing the program; null = still listed.
  delistedAt: string | null;
  edition: string | null;
  name: string;
  degreeType: string;
  subjectGroup: string | null;
  areaOfStudy: string | null;
  category: string | null;
  specialties: string[];
  subjects: string[];
  teachingLanguages: string[];
  studyModes: string[];
  startTerms: string[];
  durationSemesters: number | null;
  officialUrl: string | null;
  verificationStatus: VerificationStatus;
  // Set when someone read the program's FULL requirement list (GM-26b); null = only the DAAD summary.
  requirementsCheckedAt: string | null;
  requirementsSources: string[];
  // The second check (GM-26c): the application steps (what the student does) were read in full.
  stepsCheckedAt: string | null;
  stepsSources: string[];
  // Things we could not settle about the steps, to confirm with the university.
  openQuestions: string[];
  extra: Record<string, unknown> | null;
  university: {
    id: string;
    name: string;
    city: string | null;
    website: string | null;
    type: string;
  };
  source: SourceInfo;
  fees: Fee[];
  requirements: Requirement[];
  deadlines: Deadline[];
}

// A 404 is a normal answer ("no such program"), not a failure, so the page can say so.
export class NotFoundError extends Error {}

export async function getProgram(
  id: string,
  signal?: AbortSignal,
): Promise<ProgramDetail> {
  const response = await fetch(`${API_URL}/programs/${id}`, { signal });
  if (response.status === 404) throw new NotFoundError('Program not found');
  if (!response.ok) throw await readError(response);
  return response.json();
}

export async function getPrograms(
  filters: ProgramFilters,
  signal?: AbortSignal,
): Promise<ProgramsPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) {
      // repeated parameter: ?intake=winter&intake=summer
      for (const item of value) params.append(key, item);
    } else if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  const response = await fetch(`${API_URL}/programs?${params}`, { signal });
  if (!response.ok) throw await readError(response);
  return response.json();
}
// These types mirror the answer of POST /checklist (app/api/src/checklist/checklist.types.ts).
// Steps and documents are the content files' own shape (app/api/src/content/content.schema.ts),
// so their keys are snake_case, exactly as in the YAML. Only the fields the page reads are listed.
export type ChecklistRoute = 'uni_assist' | 'direct' | 'unknown';

export interface ChecklistProfile {
  universityKind?: 'public' | 'private';
  university?: string; // a key from the universities list, or 'other'
}

export interface ContentSource {
  url: string;
  quote: string;
  checked_at: string; // YYYY-MM-DD
}

// A building the student goes to (GM-65). `map_url` is its Google Maps listing; without one the
// location is not known and `ask` says who to ask.
export interface ContentPlace {
  name: string;
  name_ar: string;
  map_url?: string;
  hours?: string;
  ask?: string;
  ask_ar?: string;
  source: ContentSource;
}

export interface ContentLink {
  name: string;
  url: string;
  checked_at?: string; // missing = we have not opened it ourselves
}

export type ContentLinkKind = 'booking' | 'official' | 'provider_examples';

export interface ContentStep {
  key: string;
  title: string;
  phase: string;
  phase_order: number;
  where?: string;
  cost?: {
    min: number;
    max: number;
    currency: 'EUR' | 'EGP';
    source?: ContentSource; // only when the fee is not from the step's own source
  };
  estimated_days?: number; // the upper end of what we know
  estimated_days_source?: ContentSource;
  places: ContentPlace[];
  links: ContentLink[];
  links_kind?: ContentLinkKind;
  applies_to?: string;
  choose_one?: string; // steps with the same value are alternatives: only one applies (GM-43)
  tips: string[];
  warnings: string[];
  verified_at?: string; // set only when an official page confirms the step
  ar?: { where_ar?: string };
  source: ContentSource;
}

export interface ContentDocument {
  key: string;
  name: string;
  needs_translation: YesNoUnknown;
  needs_attestation: YesNoUnknown;
  notes?: string;
  // GM-65: missing = we do not know where to get it.
  where_to_get?: { office: string; how?: string; source?: ContentSource };
  source: ContentSource;
}

export interface ChecklistStep {
  step: ContentStep;
  status: 'required' | 'conditional';
  unknownFacts: ('university_kind' | 'university_status' | 'degree_in_anabin')[];
  neededBy: string[]; // program ids; empty = every student
}

export interface ChecklistDocument {
  document: ContentDocument;
  stepKeys: string[];
  neededBy: string[];
}

export interface ChecklistNote {
  code: 'direct_route_no_steps';
  programIds: string[];
}

export interface ChecklistResponse {
  programs: Array<{ id: string; name: string; route: ChecklistRoute }>;
  steps: ChecklistStep[];
  documents: ChecklistDocument[];
  notes: ChecklistNote[];
}

// Mirrors `ProfileBody` (app/api/src/profile/dto/profile.body.ts). Every field is optional:
// a missing fact is unknown, never a guess. The API checks the values (score ranges, dates).
export interface LanguageCertificate {
  test: string;
  score?: number;
  cefr?: string;
}

export interface Profile {
  degree?: string;
  fieldCategory?: string; // level 1 of the field of study: Computer Science, Engineering or Other
  field?: string; // level 2: the specialty inside the category (optional)
  university?: string;
  graduationStatus?: string;
  graduationDate?: string; // YYYY-MM-DD
  gradingSystem?: string;
  gpa?: number;
  minPassGrade?: number;
  english?: LanguageCertificate;
  taughtInEnglish?: string; // yes / no / unknown: was the bachelor taught in English
  german?: LanguageCertificate;
  greStatus?: string;
  targetIntake?: string;
  preferences?: { languageOfInstruction?: string };
}

// The two fixed lists the form offers (app/api/src/profile/profile.rules.ts). Fetched, not copied,
// so the form can never offer a value the API refuses.
export interface ProfileOptions {
  degrees: string[];
  // The field of study in two levels, the same two levels programs have.
  fieldCategories: string[];
  fieldTree: { category: string; fields: string[] }[];
  // Names only: the API never sends the anabin rating.
  universities: { key: string; name: string; name_ar?: string }[];
  otherUniversity: string;
}

export async function getProfileOptions(
  signal?: AbortSignal,
): Promise<ProfileOptions> {
  const response = await fetch(`${API_URL}/profile/options`, { signal });
  if (!response.ok) throw await readError(response);
  return response.json();
}

// Returns the profile as the API cleaned it. A 400 throws with the messages as readable text.
export async function validateProfile(
  profile: Profile,
  signal?: AbortSignal,
): Promise<Profile> {
  const response = await fetch(`${API_URL}/profile/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
    signal,
  });
  if (!response.ok) throw await readError(response);
  return response.json();
}

// A 404 here means a program id we sent does not exist (for example an old shortlist), so the
// page can offer to clear the shortlist instead of just showing an error.
export async function postChecklist(
  profile: ChecklistProfile,
  programIds: string[],
  signal?: AbortSignal,
): Promise<ChecklistResponse> {
  const response = await fetch(`${API_URL}/checklist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile, programIds }),
    signal,
  });
  if (response.status === 404) {
    throw new NotFoundError((await readError(response)).message);
  }
  if (!response.ok) throw await readError(response);
  return response.json();
}

// These types mirror the answer of POST /timeline (app/api/src/timeline/timeline.types.ts).
// Dates are 'YYYY-MM-DD' strings. The answer has step keys and program ids only: the names and
// titles come from POST /checklist, which the API's timeline is built from too.
export type Intake = 'winter' | 'summer';

export type TimelineVerdict =
  'on_track' | 'tight' | 'impossible' | 'no_deadline';

export interface TimelineConflict {
  code:
    | 'known_time_exceeds_deadline' // days = how many days short
    | 'window_not_open_yet' // date = when applications open
    | 'no_deadline_dates'
    | 'duration_unknown'; // stepKeys = steps with no known time
  stepKeys?: string[];
  days?: number;
  date?: string;
}

export interface TimelineStep {
  stepKey: string;
  status: 'required' | 'conditional';
  state: 'todo' | 'done' | 'not_needed';
  durationDays: number | null; // null = we do not know how long it takes
  startBy: string | null;
  finishBy: string | null;
  boundBy: string | null; // the program whose deadline forces the date
  late: boolean;
}

export interface ScheduleSummary {
  latestStart: string;
  slackDays: number; // negative = already late
  verdict: Exclude<TimelineVerdict, 'no_deadline'>;
}

export interface TimelineProgramResult {
  programId: string;
  deadline: string | null;
  opensOn: string | null;
  verdict: TimelineVerdict;
  schedule: ScheduleSummary | null;
  ifConditionalApply: ScheduleSummary | null;
  conflicts: TimelineConflict[];
}

export interface TimelineResponse {
  targetIntake: Intake;
  today: string;
  tightDays: number;
  steps: TimelineStep[];
  programs: TimelineProgramResult[];
  afterAdmission: string[]; // step keys with no dates
}

export async function postTimeline(
  body: {
    profile: ChecklistProfile;
    programIds: string[];
    targetIntake: Intake;
    doneStepKeys: string[];
  },
  signal?: AbortSignal,
): Promise<TimelineResponse> {
  const response = await fetch(`${API_URL}/timeline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (response.status === 404) {
    throw new NotFoundError((await readError(response)).message);
  }
  if (!response.ok) throw await readError(response);
  return response.json();
}

// These types mirror the answer of POST /matching (app/api/src/matching/matching.service.ts and
// matching.types.ts). The reason `code` is for tests and the Arabic switch; the page shows `message`.
export type Eligibility = 'eligible' | 'partially_eligible' | 'not_eligible';
export type FieldFit =
  'same_specialty' | 'same_category' | 'different' | 'unknown';
export type Outcome = 'met' | 'not_met' | 'unknown' | 'check_yourself';

export interface MatchReason {
  rule: 'english' | 'german' | 'gpa' | 'gre' | 'degree_field' | 'degree_credits';
  outcome: Outcome;
  code: string;
  message: string;
  source?: SourceInfo;
}

// One check: the day the pages were read in full, and which pages.
export interface ProgramCheck {
  checkedAt: string;
  sources: string[];
}

// What is still open on a program, by who has to act (app/api/src/matching/matching.open-items.ts).
export type OpenAction = 'on_you' | 'ask_university' | 'read_it';
export type OpenItems = Record<OpenAction, number>;

export interface MatchItem {
  status: Eligibility;
  fieldFit: FieldFit;
  openItems: OpenItems;
  // null = the full requirement list was not read, so anything it doesn't state stays unknown.
  requirementsCheck: ProgramCheck | null;
  stepsCheck: ProgramCheck | null;
  openQuestions: string[];
  program: ProgramListItem;
  reasons: MatchReason[];
}

export interface MatchResponse {
  // One page per group: the first page of each, or only the group (and page) that was asked for.
  groups: Record<Eligibility, MatchItem[]>;
  // The full size of each group, whatever page was asked for.
  totals: Record<Eligibility, number>;
  // How many "partially eligible" programs wait only for the student's own answers.
  onlyOnYou: number;
  page: number;
  limit: number;
  hiddenByPreferences: number;
}

// Which page of which group to load. Without it the answer carries the first page of every group.
export interface MatchPaging {
  status: Eligibility;
  page: number;
}

// A 400 throws a ValidationError (the saved profile is incomplete or no longer valid), so the
// page can send the student back to the profile with the API's own messages.
export async function postMatching(
  profile: Profile,
  signal?: AbortSignal,
  paging?: MatchPaging,
): Promise<MatchResponse> {
  const query = paging
    ? `?status=${paging.status}&page=${paging.page}`
    : '';
  const response = await fetch(`${API_URL}/matching${query}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
    signal,
  });
  if (!response.ok) throw await readError(response);
  return response.json();
}

// The grade on the German scale (app/api/src/profile/grade-conversion.ts). A grade below the pass
// mark is a normal answer with germanGrade null and a reason, not an error.
export type GermanGrade =
  | {
      germanGrade: number;
      nmax: number;
      nmin: number;
      minPassSource: 'student' | 'not_needed';
    }
  | { germanGrade: null; reason: string; failed: boolean };

export async function convertGrade(
  grade: { gradingSystem: string; gpa: number; minPassGrade?: number },
  signal?: AbortSignal,
): Promise<GermanGrade> {
  const response = await fetch(`${API_URL}/profile/german-grade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(grade),
    signal,
  });
  if (!response.ok) throw await readError(response);
  return response.json();
}

// --- Accounts (GM-41) -------------------------------------------------------------------------
// Every auth call sends `credentials: 'include'`: without it the browser neither stores nor sends
// the refresh cookie on a call to another port (the API is on :3000, the page on :5173).
// The refresh token itself never appears here: it lives only in that httpOnly cookie.
// These mirror app/api/src/auth/auth.controller.ts.

export interface AuthUser {
  id: string;
  username: string;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

// Registering also returns the recovery code, once (GM-57): the only way back in without email.
export interface RegisterResponse extends LoginResponse {
  recoveryCode: string;
}

export type GoogleResponse =
  | ({ needsUsername: false } & LoginResponse)
  | { needsUsername: true; signupTicket: string };

async function postAuth<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_URL}/auth/${path}`, {
    method: 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'include',
  });
  // A 400 or 409 has { fields } and becomes a ValidationError, so the form shows the message
  // under the right input ("This username is taken" under username).
  if (!response.ok) throw await readError(response);
  return response.json();
}

export const register = (username: string, password: string) =>
  postAuth<RegisterResponse>('register', { username, password });

// Forgot the password: the recovery code from sign-up is the proof. Answers with a NEW code (the
// used one is dead). Does not log you in.
export const resetPassword = (
  username: string,
  recoveryCode: string,
  newPassword: string,
) =>
  postAuth<{ recoveryCode: string }>('reset-password', {
    username,
    recoveryCode,
    newPassword,
  });

export const login = (username: string, password: string) =>
  postAuth<LoginResponse>('login', { username, password });

export const googleSignIn = (credential: string) =>
  postAuth<GoogleResponse>('google', { credential });

export const completeGoogleSignup = (signupTicket: string, username: string) =>
  postAuth<LoginResponse>('google/complete', { signupTicket, username });

// null means "not logged in" (no cookie, or the session expired or was logged out): a normal
// answer on app start, not an error. A network failure still throws.
export async function refreshSession(): Promise<LoginResponse | null> {
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  });
  if (response.status === 401) return null;
  if (!response.ok) throw await readError(response);
  return response.json();
}

export async function logout(): Promise<void> {
  const response = await fetch(`${API_URL}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) throw await readError(response);
}
