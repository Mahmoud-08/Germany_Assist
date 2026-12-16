// The timeline engine (GM-44): a pure function. No database, no clock, no AI.
// It works backward from each program's closing date: a step with nothing after it must be
// finished by the deadline, and it must start `estimated_days` earlier; the steps it needs must
// be finished by then, and so on. Same input, same output.
import { ChecklistStep } from '../checklist/checklist.types';
import {
  IsoDate,
  lastOccurrence,
  nextOccurrence,
  toDayNumber,
  toIso,
} from './deadline-dates';
import {
  ProgramDeadline,
  ScheduleSummary,
  StepState,
  Timeline,
  TimelineConflict,
  TimelineInput,
  TimelineProgram,
  TimelineProgramResult,
  TimelineStep,
} from './timeline.types';

// Fewer spare days than this and the verdict is "tight". A rule of thumb, not a fact from a
// source: it is one constant so it can be changed in one place.
export const TIGHT_DAYS = 14;

// Steps up to this phase are the application (phases 5, 10 and 20 in steps.yaml). Later phases
// (legalization, blocked account, visa) depend on the admission date, which nobody knows yet,
// so they get no dates.
export const LAST_APPLICATION_PHASE = 20;

interface Plan {
  startBy: Map<string, number>;
  finishBy: Map<string, number>;
  latestStart: number;
}

const durationOf = (c: ChecklistStep) => c.step.estimated_days ?? null;

// Step 1: which closing day to count back from. `closes` is the next time that month and day
// comes round (today counts: a deadline today is still open). `opens` is the last time its month
// and day came round on or before that, so a window that opens in November and closes in
// February opens in the previous year.
function resolveWindow(deadline: ProgramDeadline, today: number) {
  const closes = nextOccurrence(deadline.closes, today);
  const opens = deadline.opens ? lastOccurrence(deadline.opens, closes) : null;
  return { closes, opens };
}

// Step 2: the backward pass for one program. `nodes` are the steps still to do. A step must be
// finished by the deadline and by the start of every step that needs it. depends_on_any is
// treated like depends_on: we do not know which alternative the student takes, so we plan for
// the slowest one and never promise too little time.
function plan(nodes: ChecklistStep[], deadline: number): Plan {
  const byKey = new Map(nodes.map((c) => [c.step.key, c]));
  const needing = new Map<string, string[]>(nodes.map((c) => [c.step.key, []]));
  for (const c of nodes) {
    for (const dep of [...c.step.depends_on, ...c.step.depends_on_any]) {
      needing.get(dep)?.push(c.step.key);
    }
  }

  const startBy = new Map<string, number>();
  const finishBy = new Map<string, number>();
  const inProgress = new Set<string>();

  const startOf = (key: string): number => {
    const known = startBy.get(key);
    if (known !== undefined) return known;
    if (inProgress.has(key)) {
      // The content validator already rejects cycles; this only guards a bad direct call.
      throw new Error(`Timeline: dependency cycle at ${key}`);
    }
    inProgress.add(key);
    const finish = Math.min(deadline, ...needing.get(key)!.map(startOf));
    const start = finish - (durationOf(byKey.get(key)!) ?? 0);
    inProgress.delete(key);
    finishBy.set(key, finish);
    startBy.set(key, start);
    return start;
  };
  for (const key of byKey.keys()) startOf(key);

  // Nothing left to do: the application can still be sent on the last day.
  const latestStart =
    nodes.length > 0 ? Math.min(...startBy.values()) : deadline;
  return { startBy, finishBy, latestStart };
}

function summaryOf(latestStart: number, today: number): ScheduleSummary {
  const slackDays = latestStart - today;
  return {
    latestStart: toIso(latestStart),
    slackDays,
    verdict:
      slackDays < 0
        ? 'impossible'
        : slackDays < TIGHT_DAYS
          ? 'tight'
          : 'on_track',
  };
}

export function buildTimeline(input: TimelineInput): Timeline {
  const today = toDayNumber(input.today);
  const done = new Set(input.doneStepKeys ?? []);
  const kept = input.checklist.steps;
  const application = kept.filter(
    (c) => c.step.phase_order <= LAST_APPLICATION_PHASE,
  );

  // Ticking one of two alternatives (the registrar stamp or the Higher Education stamp) makes
  // the other one unnecessary.
  const doneGroups = new Set(
    application
      .filter((c) => done.has(c.step.key) && c.step.choose_one)
      .map((c) => c.step.choose_one),
  );
  const stateOf = (c: ChecklistStep): StepState =>
    done.has(c.step.key)
      ? 'done'
      : c.step.choose_one && doneGroups.has(c.step.choose_one)
        ? 'not_needed'
        : 'todo';

  // The steps still to do for one program: the ones for everyone and the ones this program
  // causes. Without conditional steps unless asked.
  const todoFor = (programId: string, withConditional: boolean) =>
    application.filter(
      (c) =>
        stateOf(c) === 'todo' &&
        (withConditional || c.status === 'required') &&
        (c.neededBy.length === 0 || c.neededBy.includes(programId)),
    );

  // Dates per step, collected over every program with a deadline: the earliest start wins.
  const best = new Map<
    string,
    { start: number; finish: number; program: string }
  >();

  const programs: TimelineProgramResult[] = input.programs.map(
    (program: TimelineProgram) => {
      const required = todoFor(program.id, false);
      const all = todoFor(program.id, true);
      const unknownTime = required
        .filter((c) => durationOf(c) === null)
        .map((c) => c.step.key);
      const conflicts: TimelineConflict[] = [];
      if (unknownTime.length > 0) {
        conflicts.push({ code: 'duration_unknown', stepKeys: unknownTime });
      }

      if (!program.deadline) {
        conflicts.push({ code: 'no_deadline_dates' });
        return {
          programId: program.id,
          deadline: null,
          opensOn: null,
          verdict: 'no_deadline',
          schedule: null,
          ifConditionalApply: null,
          conflicts,
        };
      }

      const { closes, opens } = resolveWindow(program.deadline, today);
      const headline = plan(required, closes);
      const withConditional = plan(all, closes);

      // The DATES of every step come from the plan that includes the conditional steps. It only
      // differs for a step a conditional one waits for: the anabin checks tell you whether you
      // need the ZAB statement, so they must be finished before its 90 days start. The VERDICT
      // below still counts the required steps only.
      for (const c of all) {
        const start = withConditional.startBy.get(c.step.key)!;
        const finish = withConditional.finishBy.get(c.step.key)!;
        const current = best.get(c.step.key);
        if (!current || start < current.start) {
          best.set(c.step.key, { start, finish, program: program.id });
        }
      }

      const schedule = summaryOf(headline.latestStart, today);
      if (schedule.verdict === 'impossible') {
        conflicts.push({
          code: 'known_time_exceeds_deadline',
          days: -schedule.slackDays,
        });
      }
      if (opens !== null && today < opens) {
        conflicts.push({ code: 'window_not_open_yet', date: toIso(opens) });
      }

      const hasConditional = all.length > required.length;
      return {
        programId: program.id,
        deadline: toIso(closes),
        opensOn: opens === null ? null : toIso(opens),
        verdict: schedule.verdict,
        schedule,
        ifConditionalApply: hasConditional
          ? summaryOf(withConditional.latestStart, today)
          : null,
        conflicts,
      };
    },
  );

  const steps: TimelineStep[] = application.map((c) => {
    const state = stateOf(c);
    const dates = state === 'todo' ? best.get(c.step.key) : undefined;
    const startBy: IsoDate | null = dates ? toIso(dates.start) : null;
    return {
      stepKey: c.step.key,
      status: c.status,
      state,
      durationDays: durationOf(c),
      startBy,
      finishBy: dates ? toIso(dates.finish) : null,
      boundBy: dates ? dates.program : null,
      late: dates ? dates.start < today : false,
    };
  });

  return {
    today: input.today,
    tightDays: TIGHT_DAYS,
    steps,
    programs,
    afterAdmission: kept
      .filter((c) => c.step.phase_order > LAST_APPLICATION_PHASE)
      .map((c) => c.step.key),
  };
}
