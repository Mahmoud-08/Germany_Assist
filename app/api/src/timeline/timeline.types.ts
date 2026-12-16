// Input and output of the timeline engine (GM-44). Plain data in, plain data out.
// The engine reads the checklist the checklist engine already built (which steps apply, in what
// order, and which program causes each), plus one deadline per program.
import { Checklist } from '../checklist/checklist.types';
import { IsoDate, MonthDay } from './deadline-dates';

// The Egyptian deadline row of one program for the intake the student targets (the service
// picks it). `closes` is required: a row with no closing date is passed as `null`.
export interface ProgramDeadline {
  opens?: MonthDay;
  closes: MonthDay;
}

export interface TimelineProgram {
  id: string;
  deadline: ProgramDeadline | null; // null = the program publishes no dates (never guessed)
}

export interface TimelineInput {
  today: IsoDate; // the caller reads the clock, the engine never does
  checklist: Checklist;
  programs: TimelineProgram[];
  doneStepKeys?: string[]; // steps the student ticked; they take no more time
}

// on_track     = enough time, with at least TIGHT_DAYS to spare
// tight        = it fits, with fewer than TIGHT_DAYS to spare
// impossible   = even the time we know does not fit before the deadline
// no_deadline  = the program publishes no dates, so there is nothing to count back from
export type TimelineVerdict =
  'on_track' | 'tight' | 'impossible' | 'no_deadline';

// Codes for the UI to translate, like the matching reason codes.
export type TimelineConflictCode =
  | 'known_time_exceeds_deadline' // days = how many days short
  | 'window_not_open_yet' // date = when applications open
  | 'no_deadline_dates'
  | 'duration_unknown'; // stepKeys = steps with no known time (counted as 0 days)

export interface TimelineConflict {
  code: TimelineConflictCode;
  stepKeys?: string[];
  days?: number;
  date?: IsoDate;
}

// todo        = still to do
// done        = the student ticked it
// not_needed  = the student ticked its alternative (choose_one), so this one drops out
export type StepState = 'todo' | 'done' | 'not_needed';

export interface TimelineStep {
  stepKey: string;
  status: 'required' | 'conditional';
  state: StepState;
  durationDays: number | null; // null = we do not know how long it takes
  // Null when the step is not todo, or no program with a deadline needs it.
  startBy: IsoDate | null;
  finishBy: IsoDate | null;
  // The program whose deadline forces this start date. A step shared by several programs
  // (the university stamp) gets the earliest start-by of all of them.
  boundBy: string | null;
  late: boolean; // startBy is already before today
}

export interface ScheduleSummary {
  latestStart: IsoDate; // the day the first step must begin (today or later when it fits)
  slackDays: number; // latestStart minus today; negative = already late
  verdict: Exclude<TimelineVerdict, 'no_deadline'>;
}

export interface TimelineProgramResult {
  programId: string;
  deadline: IsoDate | null;
  opensOn: IsoDate | null; // null = no opening date known
  verdict: TimelineVerdict;
  // Based on the required steps only. Null without a deadline.
  schedule: ScheduleSummary | null;
  // The same calculation with the conditional steps included (for example the 90-day ZAB
  // statement). Null when this program has no conditional steps or no deadline.
  ifConditionalApply: ScheduleSummary | null;
  conflicts: TimelineConflict[];
}

export interface Timeline {
  today: IsoDate;
  tightDays: number;
  steps: TimelineStep[]; // application steps, in checklist order
  programs: TimelineProgramResult[];
  afterAdmission: string[]; // step keys with no dates (legalization, blocked account, visa)
}
