// Input and output of the matching engine (GM-25). Plain data in, plain data out, so GM-26 can
// feed it database rows and the tests can feed it small objects.
import { RequirementType, YesNoUnknown } from '../generated/prisma/client';
import { CEFR_LEVELS, GradingSystem } from '../profile/profile.rules';

export type Cefr = (typeof CEFR_LEVELS)[number];

// One language test the student took. Same shape as the profile's english and german answers.
export interface MatchCertificate {
  test: string;
  score?: number;
  cefr?: Cefr;
}

// The profile facts matching reads. Everything is optional: a missing fact is "unknown", never a
// guess. A validated `ProfileBody` fits this type as it is.
export interface MatchProfile {
  // Field of study in two levels, like our programs: the category (Computer Science, Engineering,
  // Other) and, optionally, the specialty inside it.
  fieldCategory?: string;
  field?: string;
  gradingSystem?: GradingSystem;
  gpa?: number;
  minPassGrade?: number;
  english?: MatchCertificate;
  // Was their bachelor taught in English? Only then can the university issue a medium-of-instruction
  // (MOI) letter. yes / no / not sure.
  taughtInEnglish?: YesNoUnknown;
  german?: MatchCertificate;
  greStatus?: YesNoUnknown;
}

// Where a fact comes from (the trust rule): the page, the exact sentence, when we read it.
export interface MatchSource {
  url: string;
  quote: string;
  fetchedAt: Date;
}

// One requirement row of a program, as the database holds it.
export interface MatchRequirement {
  type: RequirementType;
  status: YesNoUnknown;
  isCheckable: boolean;
  value: unknown;
  source?: MatchSource;
}

// One program, reduced to what matching needs.
export interface MatchProgram {
  category: string | null;
  specialties: string[];
  requirements: MatchRequirement[];
  // True when someone read the program's FULL requirement list (not only the DAAD summary). Then
  // a requirement with no row is "not required". False: no row stays unknown. Optional so
  // programs that were never checked need no value.
  requirementsComplete?: boolean;
}

export type RuleName =
  'english' | 'german' | 'gpa' | 'gre' | 'degree_field' | 'degree_credits';

// met = the student satisfies it, not_met = the student does not, unknown = we cannot tell.
// check_yourself = a real requirement that only the student can compare (degree credits): it is
// shown on the card, but it never decides the program's group.
export type Outcome = 'met' | 'not_met' | 'unknown' | 'check_yourself';

// What tests assert on, and what the Arabic switch can translate from. The message is English.
export type ReasonCode =
  // the same for every rule
  | 'not_stated' // no row, or the program's status is unknown
  | 'not_required' // the program says it is not required
  | 'not_listed' // the full requirement list does not mention it, so it is not required
  | 'check_manually' // required, but free text that we never evaluate
  | 'mentioned_on_page' // the page talks about it (imported row), but nobody has read it closely
  | 'cannot_compare' // required, but the row is not in a form we can compare
  // language
  | 'no_certificate'
  | 'moi_met'
  | 'score_met'
  | 'score_low'
  | 'level_met'
  | 'level_low'
  | 'test_not_listed'
  | 'section_minimums'
  | 'exemption_possible'
  | 'can_submit_later' // required, but the proof may be handed in after admission
  // grade
  | 'degree_failed'
  | 'grade_missing'
  | 'grade_not_converted'
  | 'gpa_met'
  | 'gpa_too_low'
  // GRE
  | 'gre_have'
  | 'gre_missing'
  | 'gre_unknown'
  // degree field
  | 'field_accepted'
  | 'field_not_accepted'
  | 'field_unknown'
  | 'field_board_decides' // the program names fields, and its board decides about the others
  // degree credits
  | 'credits_not_checked'; // required credits: the student compares them with their transcript

// What one rule decides about one requirement row (before it gets a source).
export interface Verdict {
  outcome: Outcome;
  code: ReasonCode;
  values?: Record<string, string | number>;
  message: string;
}

export interface Reason extends Verdict {
  rule: RuleName;
  // The row the verdict is about. Absent when there is no row (the program says nothing) or when
  // the verdict comes from the student's own facts alone (a failed degree).
  source?: MatchSource;
}

export type Eligibility = 'eligible' | 'partially_eligible' | 'not_eligible';

// How close the student's field is to the program's topic. It never changes eligibility: a
// graduate of a neighbouring field may be accepted by name, so only the program decides that.
export type FieldFit =
  'same_specialty' | 'same_category' | 'different' | 'unknown';

export interface MatchResult {
  status: Eligibility;
  fieldFit: FieldFit;
  reasons: Reason[];
}
