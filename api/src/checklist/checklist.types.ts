// Input and output of the checklist engine (GM-19). Plain data in, plain data out.
// The engine reads the content files' own types (StepItem, DocumentItem), so GM-20 can pass
// the loaded content straight in.
import { Content, DocumentItem, StepItem } from '../content/content.schema';

export type ApplicationRoute = 'uni_assist' | 'direct' | 'unknown';

// What we know about the student. A missing field means "not told us yet", never a guess.
export interface ChecklistProfile {
  universityKind?: 'public' | 'private';
}

// One shortlisted program, already reduced to the facts the engine needs.
// The caller derives these from the database (GM-20):
//  - route: the Egyptian deadline row (non_eu, else all)
//  - requiresLanguageTest: an english_level or german_level requirement whose status is not "no"
export interface ChecklistProgram {
  id: string;
  name: string;
  route: ApplicationRoute;
  requiresLanguageTest: boolean;
  documentKeys?: string[]; // documents this program asks for on top of the general ones
}

export interface ChecklistInput {
  profile: ChecklistProfile;
  programs: ChecklistProgram[];
  content: Content;
}

// required    = the student needs it.
// conditional = depends on a fact we do not have yet (see unknownFacts); show it, marked.
export type ItemStatus = 'required' | 'conditional';

export interface ChecklistStep {
  step: StepItem;
  status: ItemStatus;
  unknownFacts: 'university_kind'[]; // why it is conditional; empty when required
  neededBy: string[]; // program ids that cause it; empty = every student
}

export interface ChecklistDocument {
  document: DocumentItem;
  stepKeys: string[]; // the kept steps that process this document
  neededBy: string[]; // program ids; empty = every student
}

// A fact the student should know that is not a step. `code` is for the UI to translate.
export interface ChecklistNote {
  code: 'direct_route_no_steps';
  programIds: string[];
}

export interface Checklist {
  steps: ChecklistStep[]; // in the order the student should do them
  documents: ChecklistDocument[];
  notes: ChecklistNote[];
}
