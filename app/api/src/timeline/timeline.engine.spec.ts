import { buildChecklist } from '../checklist/checklist.engine';
import { Checklist, ChecklistStep } from '../checklist/checklist.types';
import { loadContent } from '../content/content.loader';
import { StepItem } from '../content/content.schema';
import { toDayNumber, toIso } from './deadline-dates';
import { buildTimeline, TIGHT_DAYS } from './timeline.engine';
import { TimelineInput, TimelineProgram } from './timeline.types';

const source = {
  url: 'https://example.org',
  quote: 'q',
  checked_at: '2026-12-15',
};

// Small builders so each test shows only what it is about.
const stepItem = (key: string, extra: Partial<StepItem> = {}): StepItem => ({
  key,
  title: key,
  phase: 'P',
  phase_order: 10,
  depends_on: [],
  depends_on_any: [],
  tips: [],
  warnings: [],
  places: [],
  links: [],
  source,
  ...extra,
});

const kept = (
  key: string,
  extra: Partial<StepItem> = {},
  neededBy: string[] = [],
  status: ChecklistStep['status'] = 'required',
): ChecklistStep => ({
  step: stepItem(key, extra),
  status,
  unknownFacts: [],
  neededBy,
});

const checklist = (...steps: ChecklistStep[]): Checklist => ({
  steps,
  documents: [],
  notes: [],
});

// A deadline that closes on 15 July. Counting back: 56 days is 20 May, 42 days is 3 June.
const july15: TimelineProgram['deadline'] = { closes: { month: 7, day: 15 } };
const program = (
  id: string,
  deadline: TimelineProgram['deadline'] = july15,
): TimelineProgram => ({ id, deadline });

const TODAY = '2027-03-01';
const run = (input: Partial<TimelineInput> & { checklist: Checklist }) =>
  buildTimeline({ today: TODAY, programs: [program('p1')], ...input });

// The stamp then uni-assist: the 56-day chain the real content has.
const chain = () =>
  checklist(
    kept('stamp', { estimated_days: 14 }),
    kept('apply', {
      estimated_days: 42,
      depends_on: ['stamp'],
      phase_order: 20,
    }),
  );
const byKey = (t: ReturnType<typeof run>, key: string) =>
  t.steps.find((s) => s.stepKey === key)!;

describe('buildTimeline: counting back from the deadline', () => {
  it('starts the last step its duration before the deadline and the one before it earlier', () => {
    const t = run({ checklist: chain() });
    expect(byKey(t, 'apply')).toMatchObject({
      startBy: '2027-06-03',
      finishBy: '2027-07-15',
    });
    expect(byKey(t, 'stamp')).toMatchObject({
      startBy: '2027-05-20',
      finishBy: '2027-06-03',
    });
  });

  it('is on track with plenty of time', () => {
    const [p] = run({ checklist: chain() }).programs;
    expect(p.deadline).toBe('2027-07-15');
    expect(p.verdict).toBe('on_track');
    expect(p.schedule).toEqual({
      latestStart: '2027-05-20',
      slackDays: 80,
      verdict: 'on_track',
    });
    expect(p.conflicts).toEqual([]);
  });

  it('starts steps with nothing between them at the same time, each ending at the deadline', () => {
    const t = run({
      checklist: checklist(
        kept('a', { estimated_days: 10 }),
        kept('b', { estimated_days: 20 }),
      ),
    });
    expect(byKey(t, 'a').startBy).toBe('2027-07-05');
    expect(byKey(t, 'b').startBy).toBe('2027-06-25');
    expect(t.programs[0].schedule!.latestStart).toBe('2027-06-25');
  });

  it('plans for the slowest alternative when a step needs any one of several', () => {
    const t = run({
      checklist: checklist(
        kept('fast', { estimated_days: 10 }),
        kept('slow', { estimated_days: 30 }),
        kept('last', { estimated_days: 5, depends_on_any: ['fast', 'slow'] }),
      ),
    });
    expect(byKey(t, 'last').startBy).toBe('2027-07-10');
    expect(byKey(t, 'slow').startBy).toBe('2027-06-10'); // 30 days before 10 July
    expect(byKey(t, 'fast').startBy).toBe('2027-06-30');
    expect(t.programs[0].schedule!.latestStart).toBe('2027-06-10');
  });
});

describe('buildTimeline: tight and impossible timelines', () => {
  // The chain needs 56 days, so the latest start is 20 May.
  const slackOf = (today: string) =>
    run({ today, checklist: chain() }).programs[0];

  it.each([
    ['2027-05-06', 14, 'on_track'],
    ['2027-05-07', 13, 'tight'],
    ['2027-05-20', 0, 'tight'],
    ['2027-05-21', -1, 'impossible'],
  ])('starting on %s leaves %s days: %s', (today, slack, verdict) => {
    const p = slackOf(today);
    expect(p.schedule!.slackDays).toBe(slack);
    expect(p.verdict).toBe(verdict);
  });

  it('treats the tight limit as TIGHT_DAYS', () => {
    expect(TIGHT_DAYS).toBe(14);
  });

  it('says how many days short an impossible timeline is, and marks the steps that should have started', () => {
    const t = run({ today: '2027-06-15', checklist: chain() });
    const p = t.programs[0];
    expect(p.verdict).toBe('impossible');
    expect(p.conflicts).toContainEqual({
      code: 'known_time_exceeds_deadline',
      days: 26,
    });
    expect(byKey(t, 'stamp').late).toBe(true); // 20 May
    expect(byKey(t, 'apply').late).toBe(true); // 3 June
  });

  it('a step that should already have begun is late, one that has not is not', () => {
    const t = run({ today: '2027-05-25', checklist: chain() });
    expect(byKey(t, 'stamp').late).toBe(true); // 20 May
    expect(byKey(t, 'apply').late).toBe(false); // 3 June
  });

  it('is impossible when the deadline is today and any known time is left', () => {
    const [p] = run({ today: '2027-07-15', checklist: chain() }).programs;
    expect(p.deadline).toBe('2027-07-15');
    expect(p.verdict).toBe('impossible');
  });
});

describe('buildTimeline: times we do not know', () => {
  it('counts an unknown duration as 0 days, flags the step and keeps its duration null', () => {
    const t = run({
      checklist: checklist(
        kept('known', { estimated_days: 10 }),
        kept('unknown', { depends_on: ['known'] }),
      ),
    });
    expect(byKey(t, 'unknown')).toMatchObject({
      durationDays: null,
      startBy: '2027-07-15',
    });
    expect(byKey(t, 'known').startBy).toBe('2027-07-05');
    expect(t.programs[0].conflicts).toContainEqual({
      code: 'duration_unknown',
      stepKeys: ['unknown'],
    });
  });

  it('never calls a timeline impossible because of steps with no known time', () => {
    const c = checklist(kept('a'), kept('b', { depends_on: ['a'] }));
    for (const today of ['2027-03-01', '2027-07-14', '2027-07-15']) {
      expect(run({ today, checklist: c }).programs[0].verdict).not.toBe(
        'impossible',
      );
    }
  });
});

describe('buildTimeline: several programs', () => {
  const shared = () =>
    checklist(
      kept('stamp', { estimated_days: 14 }),
      kept(
        'apply1',
        { estimated_days: 42, depends_on: ['stamp'], phase_order: 20 },
        ['p1'],
      ),
      kept(
        'apply2',
        { estimated_days: 42, depends_on: ['stamp'], phase_order: 20 },
        ['p2'],
      ),
    );
  const june1 = { closes: { month: 6, day: 1 } };

  it('gives a shared step the earliest start and names the program that forces it', () => {
    const t = run({
      checklist: shared(),
      programs: [program('p1'), program('p2', june1)],
    });
    // p1 alone: 20 May. p2 closes 1 June: 56 days back is 6 April.
    expect(byKey(t, 'stamp')).toMatchObject({
      startBy: '2027-04-06',
      boundBy: 'p2',
    });
    expect(byKey(t, 'apply1')).toMatchObject({ boundBy: 'p1' });
    expect(byKey(t, 'apply2')).toMatchObject({ boundBy: 'p2' });
  });

  it('judges each program on its own steps', () => {
    const t = run({
      today: '2027-04-20',
      checklist: shared(),
      programs: [program('p1'), program('p2', june1)],
    });
    expect(t.programs.map((p) => [p.programId, p.verdict])).toEqual([
      ['p1', 'on_track'],
      ['p2', 'impossible'],
    ]);
  });

  it('breaks a tie in favour of the first program', () => {
    const t = run({
      checklist: shared(),
      programs: [program('p1'), program('p2')],
    });
    expect(byKey(t, 'stamp').boundBy).toBe('p1');
  });

  it('gives a program with no dates a verdict, a conflict and no dates, without hiding the others', () => {
    const t = run({
      checklist: shared(),
      programs: [program('p1'), program('p2', null)],
    });
    const p2 = t.programs[1];
    expect(p2).toMatchObject({
      verdict: 'no_deadline',
      deadline: null,
      schedule: null,
    });
    expect(p2.conflicts).toContainEqual({ code: 'no_deadline_dates' });
    expect(byKey(t, 'apply2').startBy).toBeNull();
    expect(byKey(t, 'apply1').startBy).toBe('2027-06-03');
    expect(byKey(t, 'stamp').boundBy).toBe('p1');
  });

  it('gives no dates at all when no program has a deadline', () => {
    const t = run({ checklist: shared(), programs: [program('p1', null)] });
    expect(t.steps.every((s) => s.startBy === null)).toBe(true);
    expect(run({ checklist: shared(), programs: [] }).programs).toEqual([]);
  });
});

describe('buildTimeline: conditional steps', () => {
  const withZab = () =>
    checklist(
      kept('stamp', { estimated_days: 14 }),
      kept('apply', {
        estimated_days: 42,
        depends_on: ['stamp'],
        phase_order: 20,
      }),
      kept('zab', { estimated_days: 90, phase_order: 5 }, [], 'conditional'),
    );

  it('judges on the required steps and shows what would change if the conditional step applies', () => {
    const t = run({ checklist: withZab() });
    const p = t.programs[0];
    expect(p.verdict).toBe('on_track');
    expect(p.schedule!.latestStart).toBe('2027-05-20');
    expect(p.ifConditionalApply).toEqual({
      latestStart: '2027-04-16', // 90 days before 15 July
      slackDays: 46,
      verdict: 'on_track',
    });
  });

  it('can be impossible only if the conditional step applies', () => {
    const p = run({ today: '2027-05-01', checklist: withZab() }).programs[0];
    expect(p.verdict).toBe('on_track');
    expect(p.ifConditionalApply!.verdict).toBe('impossible');
  });

  it('dates the conditional step itself and leaves the required steps on their own plan', () => {
    const t = run({ checklist: withZab() });
    expect(byKey(t, 'zab')).toMatchObject({
      status: 'conditional',
      startBy: '2027-04-16',
    });
    expect(byKey(t, 'stamp').startBy).toBe('2027-05-20');
  });

  it('dates a required step early enough for the conditional step that waits for it', () => {
    const t = run({
      checklist: checklist(
        kept('check', { phase_order: 5 }),
        kept(
          'zab',
          { estimated_days: 90, phase_order: 5, depends_on: ['check'] },
          [],
          'conditional',
        ),
        kept('apply', { estimated_days: 42, phase_order: 20 }),
      ),
    });
    expect(byKey(t, 'zab').startBy).toBe('2027-04-16');
    expect(byKey(t, 'check').finishBy).toBe('2027-04-16');
    expect(byKey(t, 'apply').startBy).toBe('2027-06-03');
    // The verdict still counts the required steps only.
    expect(t.programs[0].schedule!.latestStart).toBe('2027-06-03');
  });

  it('has no "if" summary when nothing is conditional', () => {
    expect(
      run({ checklist: chain() }).programs[0].ifConditionalApply,
    ).toBeNull();
  });
});

describe('buildTimeline: steps the student has done', () => {
  it('takes a done step out of the chain', () => {
    const t = run({ checklist: chain(), doneStepKeys: ['stamp'] });
    expect(byKey(t, 'stamp')).toMatchObject({
      state: 'done',
      startBy: null,
      finishBy: null,
      late: false,
    });
    expect(t.programs[0].schedule!.latestStart).toBe('2027-06-03');
  });

  it('is on the deadline day itself when everything is done', () => {
    const [p] = run({
      today: '2027-07-10',
      checklist: chain(),
      doneStepKeys: ['stamp', 'apply'],
    }).programs;
    expect(p.schedule).toEqual({
      latestStart: '2027-07-15',
      slackDays: 5,
      verdict: 'tight',
    });
  });

  it('drops the alternative of a step that is done (choose_one)', () => {
    const t = run({
      checklist: checklist(
        kept('registrar', { estimated_days: 10, choose_one: 'stamp' }),
        kept('council', { estimated_days: 30, choose_one: 'stamp' }),
      ),
      doneStepKeys: ['registrar'],
    });
    expect(byKey(t, 'registrar').state).toBe('done');
    expect(byKey(t, 'council')).toMatchObject({
      state: 'not_needed',
      startBy: null,
    });
    expect(t.programs[0].schedule!.latestStart).toBe('2027-07-15');
  });

  it('ignores a done key that is not in the checklist', () => {
    expect(() =>
      run({ checklist: chain(), doneStepKeys: ['nope'] }),
    ).not.toThrow();
  });
});

describe('buildTimeline: the deadline and its window', () => {
  it("moves to next year when this year's closing day has passed", () => {
    const [p] = run({ today: '2027-07-16', checklist: chain() }).programs;
    expect(p.deadline).toBe('2028-07-15');
    expect(p.verdict).toBe('on_track');
  });

  it('says applications are not open yet', () => {
    const open = {
      opens: { month: 3, day: 15 },
      closes: { month: 7, day: 15 },
    };
    const [p] = run({
      checklist: chain(),
      programs: [program('p1', open)],
    }).programs;
    expect(p.opensOn).toBe('2027-03-15');
    expect(p.conflicts).toContainEqual({
      code: 'window_not_open_yet',
      date: '2027-03-15',
    });
  });

  it('says nothing about opening once the window is open', () => {
    const open = {
      opens: { month: 3, day: 15 },
      closes: { month: 7, day: 15 },
    };
    const [p] = run({
      today: '2027-04-01',
      checklist: chain(),
      programs: [program('p1', open)],
    }).programs;
    expect(p.opensOn).toBe('2027-03-15');
    expect(p.conflicts.map((c) => c.code)).not.toContain('window_not_open_yet');
  });

  // A summer-intake window that opens in November and closes in February.
  const crossYear = {
    opens: { month: 11, day: 1 },
    closes: { month: 2, day: 15 },
  };

  it('starts a window that crosses new year in the previous year', () => {
    const [p] = run({
      today: '2026-12-15',
      checklist: chain(),
      programs: [program('p1', crossYear)],
    }).programs;
    expect(p.deadline).toBe('2027-02-15');
    expect(p.opensOn).toBe('2026-11-01');
    expect(p.conflicts.map((c) => c.code)).not.toContain('window_not_open_yet');
  });

  it('before a cross-year window opens, reports the opening in the right year', () => {
    const [p] = run({
      today: '2026-08-01',
      checklist: chain(),
      programs: [program('p1', crossYear)],
    }).programs;
    expect(p.opensOn).toBe('2026-11-01');
    expect(p.conflicts).toContainEqual({
      code: 'window_not_open_yet',
      date: '2026-11-01',
    });
  });

  it('has no opening date when the program gives none', () => {
    expect(run({ checklist: chain() }).programs[0].opensOn).toBeNull();
  });
});

describe('buildTimeline: what has no dates', () => {
  it('lists the later phases without dates and keeps them out of the steps', () => {
    const t = run({
      checklist: checklist(
        kept('apply', { estimated_days: 42, phase_order: 20 }),
        kept('legalize', { estimated_days: 30, phase_order: 30 }),
        kept('visa', { estimated_days: 35, phase_order: 40 }),
      ),
    });
    expect(t.steps.map((s) => s.stepKey)).toEqual(['apply']);
    expect(t.afterAdmission).toEqual(['legalize', 'visa']);
    expect(t.programs[0].schedule!.latestStart).toBe('2027-06-03');
  });

  it('gives the same answer for the same input and does not change its input', () => {
    const input = { checklist: chain(), doneStepKeys: ['stamp'] };
    const before = JSON.stringify(input);
    expect(run(input)).toEqual(run(input));
    expect(JSON.stringify(input)).toBe(before);
  });

  it('refuses a dependency cycle', () => {
    const c = checklist(
      kept('a', { depends_on: ['b'] }),
      kept('b', { depends_on: ['a'] }),
    );
    expect(() => run({ checklist: c })).toThrow(/cycle/);
  });
});

describe('buildTimeline with the real Egypt content', () => {
  const content = loadContent();
  const uniAssist = {
    id: 'ua',
    name: 'ua',
    route: 'uni_assist' as const,
    requiresLanguageTest: true,
  };

  it('plans the stamp and then uni-assist as one 56-day chain for a public-university student', () => {
    const list = buildChecklist({
      profile: { universityKind: 'public' },
      programs: [uniAssist],
      content,
    });
    const t = buildTimeline({
      today: '2027-01-04',
      checklist: list,
      programs: [program('ua')],
    });

    expect(byKey(t, 's1_university_stamp').startBy).toBe('2027-05-20');
    expect(byKey(t, 'u1_uni_assist_standard').startBy).toBe('2027-06-03');
    expect(byKey(t, 'u2_uni_assist_vpd').startBy).toBe('2027-06-03');
    expect(toDayNumber('2027-07-15') - toDayNumber('2027-05-20')).toBe(56);

    // The ZAB statement is conditional (anabin status unknown): it never decides the verdict.
    const p = t.programs[0];
    expect(p.schedule!.latestStart).toBe('2027-05-20');
    expect(p.ifConditionalApply!.latestStart).toBe(
      toIso(toDayNumber('2027-07-15') - 90),
    );

    // The anabin checks come before the ZAB statement, so they are dated before it starts.
    expect(byKey(t, 'a2_anabin_degree').finishBy).toBe(
      byKey(t, 'a3_zab_statement').startBy,
    );

    // Steps with no time in the content are flagged, not guessed.
    const unknown = p.conflicts.find((c) => c.code === 'duration_unknown')!;
    expect(unknown.stepKeys).toEqual(
      expect.arrayContaining(['a1_anabin_university', 's2_registrar_stamp']),
    );
    expect(unknown.stepKeys).not.toContain('s1_university_stamp');
  });

  it('keeps the visa chain out of the dated steps', () => {
    const list = buildChecklist({
      profile: { universityKind: 'public' },
      programs: [uniAssist],
      content,
    });
    const t = buildTimeline({
      today: '2027-01-04',
      checklist: list,
      programs: [program('ua')],
    });
    expect(t.afterAdmission).toContain('v1_visa_appointment');
    expect(t.afterAdmission).toContain('s4_foreign_ministry');
    expect(t.steps.map((s) => s.stepKey)).not.toContain('v1_visa_appointment');
  });
});
