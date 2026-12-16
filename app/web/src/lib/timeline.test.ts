import { describe, expect, it } from 'vitest';
import type {
  ChecklistResponse,
  ChecklistStep,
  TimelineResponse,
  TimelineStep,
} from '../api/client';
import { buildView, calendarEvents, conflictText, type RouteItem } from './timeline';

const content = (
  key: string,
  status: ChecklistStep['status'] = 'required',
): ChecklistStep => ({
  step: {
    key,
    title: `Title ${key}`,
    phase: 'Phase',
    phase_order: 10,
    places: [],
    links: [],
    tips: [],
    warnings: [],
    source: { url: 'https://example.org/a', quote: 'q', checked_at: '2026-12-01' },
  },
  status,
  unknownFacts: [],
  neededBy: [],
});

const step = (stepKey: string, over: Partial<TimelineStep> = {}): TimelineStep => ({
  stepKey,
  status: 'required',
  state: 'todo',
  durationDays: 14,
  startBy: '2027-03-01',
  finishBy: '2027-03-15',
  boundBy: 'p1',
  late: false,
  ...over,
});

const program = (programId: string, deadline: string | null, opensOn: string | null = null) => ({
  programId,
  deadline,
  opensOn,
  verdict: deadline ? ('on_track' as const) : ('no_deadline' as const),
  schedule: null,
  ifConditionalApply: null,
  conflicts: [],
});

const checklist = (steps: ChecklistStep[]): ChecklistResponse => ({
  programs: [
    { id: 'p1', name: 'AI, Somewhere', route: 'uni_assist' },
    { id: 'p2', name: 'Robotics', route: 'unknown' },
  ],
  steps,
  documents: [],
  notes: [],
});

const timeline = (
  steps: TimelineStep[],
  programs = [program('p1', '2027-06-08', '2027-04-15')],
  afterAdmission: string[] = [],
): TimelineResponse => ({
  targetIntake: 'winter',
  today: '2026-12-16',
  tightDays: 14,
  steps,
  programs,
  afterAdmission,
});

const label = (item: RouteItem) =>
  item.kind === 'step' ? item.key : item.kind;

describe('buildView', () => {
  it('puts today, openings, steps and deadlines in date order', () => {
    const view = buildView(
      timeline([
        step('b', { startBy: '2027-05-01' }),
        step('a', { startBy: '2027-03-01' }),
      ]),
      checklist([content('a'), content('b')]),
    );
    expect(view.route.map(label)).toEqual(['today', 'a', 'opens', 'b', 'deadline']);
  });

  it('keeps the checklist order for steps on the same day', () => {
    const view = buildView(
      timeline([step('a'), step('b')]),
      checklist([content('a'), content('b')]),
    );
    expect(view.route.map(label).slice(1, 3)).toEqual(['a', 'b']);
  });

  it('dates a step by when to start, or by when to finish if the time is unknown', () => {
    const view = buildView(
      timeline([
        step('known'),
        step('unknown', { durationDays: null, startBy: '2027-03-15' }),
      ]),
      checklist([content('known'), content('unknown')]),
    );
    const items = view.route.filter((i) => i.kind === 'step');
    expect(items.map((i) => [i.key, i.action, i.date])).toEqual([
      ['known', 'start', '2027-03-01'],
      ['unknown', 'finish', '2027-03-15'],
    ]);
  });

  it('separates done and undated steps, and drops the alternative not needed', () => {
    const view = buildView(
      timeline([
        step('done', { state: 'done', startBy: null, finishBy: null }),
        step('other', { state: 'not_needed', startBy: null, finishBy: null }),
        step('nodate', { startBy: null, finishBy: null }),
      ]),
      checklist([content('done'), content('other'), content('nodate')]),
    );
    expect(view.done.map((s) => s.key)).toEqual(['done']);
    expect(view.undated.map((s) => s.key)).toEqual(['nodate']);
    expect(view.route.filter((i) => i.kind === 'step')).toEqual([]);
  });

  it('lists the after-admission steps without dates', () => {
    const view = buildView(
      timeline([], [], ['visa']),
      checklist([content('visa')]),
    );
    expect(view.afterAdmission.map((s) => s.key)).toEqual(['visa']);
  });

  it('leaves out an opening date that has already passed', () => {
    const view = buildView(
      timeline([], [program('p1', '2027-01-15', '2026-11-15')]),
      checklist([]),
    );
    expect(view.route.map(label)).toEqual(['today', 'deadline']);
  });

  it('names the program that sets a date only when it is not the earliest deadline', () => {
    const one = buildView(timeline([step('a')]), checklist([content('a')]));
    const two = buildView(
      timeline(
        [step('a', { boundBy: 'p1' }), step('b', { boundBy: 'p2' })],
        [program('p1', '2027-06-08'), program('p2', '2027-05-01')],
      ),
      checklist([content('a'), content('b')]),
    );
    const setBy = (v: typeof one) =>
      v.route.flatMap((i) => (i.kind === 'step' ? [i.setBy] : []));
    expect(setBy(one)).toEqual([undefined]);
    expect(setBy(two)).toEqual(['AI, Somewhere', undefined]);
    expect(one.countedFrom).toBeUndefined();
    expect(two.countedFrom).toEqual({ name: 'Robotics', date: '2027-05-01' });
  });
});

describe('calendarEvents', () => {
  const events = (
    steps: TimelineStep[],
    contents: ChecklistStep[],
    programs = [program('p1', '2027-06-08', '2027-04-15')],
  ) =>
    calendarEvents(
      buildView(timeline(steps, programs), checklist(contents)),
      '2026-12-16',
      'winter',
      'http://app',
    );

  it('makes one event per step, opening and deadline, and none for today', () => {
    expect(events([step('a')], [content('a')]).map((e) => e.summary)).toEqual([
      'Start: Title a',
      'Applications open: AI, Somewhere',
      'Deadline: AI, Somewhere',
    ]);
  });

  it('gives the same ids on every export, different per intake', () => {
    const view = buildView(timeline([step('a')]), checklist([content('a')]));
    const ids = (intake: 'winter' | 'summer') =>
      calendarEvents(view, '2026-12-16', intake, 'http://app').map((e) => e.uid);
    expect(ids('winter')).toEqual(ids('winter'));
    expect(ids('winter')[0]).toBe('step-a-winter@germany-assist');
    expect(ids('summer')[0]).not.toBe(ids('winter')[0]);
  });

  it('puts a late step on today and says when it should have started', () => {
    const [first] = events(
      [step('a', { startBy: '2026-12-01', finishBy: '2026-12-15', late: true })],
      [content('a')],
    );
    expect(first.date).toBe('2026-12-16');
    expect(first.summary).toBe('Start now: Title a');
    expect(first.description).toContain('should have started on 1 Dec 2026');
  });

  it('says "finish by" and why when the time is unknown', () => {
    const [first] = events(
      [step('a', { durationDays: null, startBy: '2027-03-15' })],
      [content('a')],
    );
    expect(first.date).toBe('2027-03-15');
    expect(first.summary).toBe('Finish by: Title a');
    expect(first.description).toContain("We don't know how long this takes");
  });

  it('marks a step that depends on the student', () => {
    const [first] = events(
      [step('a', { status: 'conditional' })],
      [content('a', 'conditional')],
    );
    expect(first.summary).toBe('Start: Title a (if it applies)');
    expect(first.description).toContain('Only if it applies to you');
  });

  it('leaves out done steps', () => {
    const list = events(
      [step('a', { state: 'done', startBy: null, finishBy: null })],
      [content('a')],
    );
    expect(list.map((e) => e.uid.split('-')[0])).toEqual(['opens', 'deadline']);
  });
});

describe('conflictText', () => {
  it('turns the codes into sentences', () => {
    expect(
      conflictText({ code: 'known_time_exceeds_deadline', days: 1 }),
    ).toContain('1 day short');
    expect(
      conflictText({ code: 'window_not_open_yet', date: '2027-04-15' }),
    ).toContain('15 Apr 2027');
    expect(
      conflictText({ code: 'duration_unknown', stepKeys: ['a', 'b'] }),
    ).toContain('2 of the steps take,');
  });
});
