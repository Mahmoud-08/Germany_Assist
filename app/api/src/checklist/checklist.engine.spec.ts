import {
  AnabinStatus,
  DocumentItem,
  StepItem,
} from '../content/content.schema';
import { loadContent } from '../content/content.loader';
import { buildChecklist } from './checklist.engine';
import { ChecklistProgram, EngineContent } from './checklist.types';

const source = {
  url: 'https://example.org',
  quote: 'q',
  checked_at: '2026-10-27',
};

// Small builders so each test shows only what it is about.
const step = (key: string, extra: Partial<StepItem> = {}): StepItem => ({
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

const doc = (key: string, steps: string[] = []): DocumentItem => ({
  key,
  name: key,
  needs_translation: 'unknown',
  needs_attestation: 'unknown',
  steps,
  source,
});

const program = (
  id: string,
  extra: Partial<ChecklistProgram> = {},
): ChecklistProgram => ({
  id,
  name: id,
  route: 'unknown',
  requiresLanguageTest: false,
  ...extra,
});

const run = (
  content: EngineContent,
  programs: ChecklistProgram[] = [],
  universityKind?: 'public' | 'private',
) => buildChecklist({ profile: { universityKind }, programs, content });

const stepKeys = (c: ReturnType<typeof run>) => c.steps.map((s) => s.step.key);

describe('buildChecklist ordering', () => {
  it('puts a step after the steps it depends on, even if the file lists it first', () => {
    const c = run({
      steps: [step('b', { depends_on: ['a'] }), step('a')],
      documents: [],
    });
    expect(stepKeys(c)).toEqual(['a', 'b']);
  });

  it('orders by phase first, then by file order', () => {
    const c = run({
      steps: [
        step('late', { phase_order: 30 }),
        step('x', { phase_order: 10 }),
        step('early', { phase_order: 10 }),
      ],
      documents: [],
    });
    expect(stepKeys(c)).toEqual(['x', 'early', 'late']);
  });

  it('lets a dependency pull a later-phase step forward only as far as needed', () => {
    const c = run({
      steps: [
        step('a', { phase_order: 30 }),
        step('b', { phase_order: 10, depends_on: ['a'] }),
      ],
      documents: [],
    });
    expect(stepKeys(c)).toEqual(['a', 'b']);
  });

  it('gives the same answer for the same input', () => {
    const content = loadContent();
    const programs = [program('p1', { route: 'uni_assist' })];
    expect(run(content, programs)).toEqual(run(content, programs));
  });

  it('throws on a dependency cycle instead of looping', () => {
    expect(() =>
      run({
        steps: [
          step('a', { depends_on: ['b'] }),
          step('b', { depends_on: ['a'] }),
        ],
        documents: [],
      }),
    ).toThrow(/cycle/);
  });
});

describe('buildChecklist depends_on_any', () => {
  const content: EngineContent = {
    steps: [
      step('pub', { when: { university_kind: 'public' } }),
      step('priv', { when: { university_kind: 'private' } }),
      step('ministry', { depends_on_any: ['pub', 'priv'], phase_order: 30 }),
    ],
    documents: [],
  };

  it('keeps the ministry step after the stamp that applies', () => {
    expect(stepKeys(run(content, [], 'public'))).toEqual(['pub', 'ministry']);
    expect(stepKeys(run(content, [], 'private'))).toEqual(['priv', 'ministry']);
  });

  it('shows both stamps as conditional when the university kind is unknown', () => {
    const c = run(content);
    expect(stepKeys(c)).toEqual(['pub', 'priv', 'ministry']);
    expect(c.steps.map((s) => s.status)).toEqual([
      'conditional',
      'conditional',
      'required',
    ]);
    expect(c.steps[0].unknownFacts).toEqual(['university_kind']);
  });
});

describe('buildChecklist programs', () => {
  const content: EngineContent = {
    steps: [
      step('base'),
      step('standard', { when: { route: ['uni_assist'] } }),
      step('vpd', { when: { route: ['uni_assist', 'unknown'] } }),
      step('lang', { when: { language_test: true } }),
      step('both', { when: { route: ['uni_assist'], language_test: true } }),
    ],
    documents: [],
  };

  it('with no programs keeps only the steps for everyone', () => {
    expect(stepKeys(run(content))).toEqual(['base']);
  });

  it('adds each step once and records which programs cause it', () => {
    const c = run(content, [
      program('p1', { route: 'uni_assist' }),
      program('p2', { route: 'uni_assist', requiresLanguageTest: true }),
      program('p3', { route: 'unknown' }),
      program('p4', { route: 'direct' }),
    ]);
    const owners = Object.fromEntries(
      c.steps.map((s) => [s.step.key, s.neededBy]),
    );
    expect(owners).toEqual({
      base: [],
      standard: ['p1', 'p2'],
      vpd: ['p1', 'p2', 'p3'],
      lang: ['p2'],
      both: ['p2'],
    });
  });

  it('adds the language step only when a program asks for a test', () => {
    expect(stepKeys(run(content, [program('p1')]))).not.toContain('lang');
    expect(
      stepKeys(run(content, [program('p1', { requiresLanguageTest: true })])),
    ).toContain('lang');
  });

  it('drops a step when no single program meets all its conditions', () => {
    const c = run(content, [
      program('p1', { route: 'uni_assist' }),
      program('p2', { route: 'direct', requiresLanguageTest: true }),
    ]);
    expect(stepKeys(c)).not.toContain('both');
  });

  it('notes the programs on the direct route', () => {
    const c = run(content, [program('p1', { route: 'direct' }), program('p2')]);
    expect(c.notes).toEqual([
      { code: 'direct_route_no_steps', programIds: ['p1'] },
    ]);
    expect(run(content, [program('p2')]).notes).toEqual([]);
  });
});

describe('buildChecklist documents', () => {
  const content: EngineContent = {
    steps: [
      step('stamp'),
      step('vpd', { when: { route: ['uni_assist'] } }),
      step('dropped', { when: { route: ['direct'] } }),
    ],
    documents: [
      doc('cv'),
      doc('certificate', ['stamp', 'vpd']),
      doc('vpd_form', ['vpd']),
      doc('direct_only', ['dropped']),
    ],
  };

  it('lists a shared document once, even with several programs', () => {
    const c = run(content, [
      program('p1', { route: 'uni_assist' }),
      program('p2', { route: 'uni_assist' }),
    ]);
    const keys = c.documents.map((d) => d.document.key);
    expect(keys.filter((k) => k === 'certificate')).toHaveLength(1);
    expect(
      c.documents.find((d) => d.document.key === 'certificate'),
    ).toMatchObject({
      stepKeys: ['stamp', 'vpd'],
      neededBy: [], // the "stamp" step is for everyone
    });
  });

  it('merges neededBy for a document only program steps need', () => {
    const c = run(content, [
      program('p1', { route: 'uni_assist' }),
      program('p2', { route: 'uni_assist' }),
      program('p3', { route: 'direct' }),
    ]);
    expect(
      c.documents.find((d) => d.document.key === 'vpd_form')?.neededBy,
    ).toEqual(['p1', 'p2']);
  });

  it('leaves out a document whose steps were all dropped', () => {
    const c = run(content, [program('p1', { route: 'uni_assist' })]);
    expect(c.documents.map((d) => d.document.key)).not.toContain('direct_only');
  });

  it('adds a document a program names, and lists it once for two programs', () => {
    const c = run(content, [
      program('p1', { documentKeys: ['direct_only'] }),
      program('p2', { documentKeys: ['direct_only'] }),
    ]);
    const found = c.documents.filter((d) => d.document.key === 'direct_only');
    expect(found).toHaveLength(1);
    expect(found[0].neededBy).toEqual(['p1', 'p2']);
  });

  it('orders documents by their first step, with general documents last', () => {
    const c = run(content, [program('p1', { route: 'uni_assist' })]);
    expect(c.documents.map((d) => d.document.key)).toEqual([
      'certificate',
      'vpd_form',
      'cv',
    ]);
  });

  it('rejects a program that names an unknown document', () => {
    expect(() =>
      run(content, [program('p1', { documentKeys: ['nope'] })]),
    ).toThrow(/unknown document "nope"/);
  });
});

describe('buildChecklist with the real Egypt content', () => {
  const content = loadContent();
  const shortlist = [
    program('uni-assist-test', {
      route: 'uni_assist',
      requiresLanguageTest: true,
    }),
    program('direct'),
    program('direct2', { route: 'direct' }),
  ];

  it.each([
    ['public', 's2_registrar_stamp', 's2b_supreme_council_stamp'],
    ['private', 's2b_supreme_council_stamp', 's2_registrar_stamp'],
  ] as const)('a %s-university student gets %s and not %s', (kind, yes, no) => {
    const keys = stepKeys(run(content, shortlist, kind));
    expect(keys).toContain(yes);
    expect(keys).not.toContain(no);
  });

  it('puts every step after all the steps it depends on', () => {
    for (const kind of [undefined, 'public', 'private'] as const) {
      const c = run(content, shortlist, kind);
      const position = new Map(stepKeys(c).map((k, i) => [k, i]));
      for (const { step: s } of c.steps) {
        for (const dep of [...s.depends_on, ...s.depends_on_any]) {
          if (position.has(dep)) {
            expect(position.get(dep)!).toBeLessThan(position.get(s.key)!);
          }
        }
      }
    }
  });

  it('has no duplicate steps or documents', () => {
    const c = run(content, shortlist);
    expect(new Set(stepKeys(c)).size).toBe(c.steps.length);
    const docs = c.documents.map((d) => d.document.key);
    expect(new Set(docs).size).toBe(docs.length);
  });

  it('gives an empty shortlist the Egypt base path without program steps', () => {
    const keys = stepKeys(run(content, [], 'public'));
    expect(keys).toContain('v1_visa_appointment');
    expect(keys).not.toContain('u1_uni_assist_standard');
    expect(keys).not.toContain('l1_language_test');
  });
});

describe('ZAB step and the anabin rating of the university (GM-23b)', () => {
  const content = loadContent();
  const zab = (anabinStatus?: AnabinStatus) =>
    buildChecklist({
      profile: { anabinStatus },
      programs: [],
      content,
    }).steps.find((s) => s.step.key === 'a3_zab_statement')!;

  it('is required for an H- university', () => {
    expect(zab('h_minus').status).toBe('required');
  });

  it.each(['h_plus', 'h_plus_minus'] as const)(
    'stays conditional on the degree for %s',
    (status) => {
      const s = zab(status);
      expect(s.status).toBe('conditional');
      expect(s.unknownFacts).toEqual(['degree_in_anabin']);
    },
  );

  it('stays conditional when the university is unknown', () => {
    const s = zab(undefined);
    expect(s.status).toBe('conditional');
    expect(s.unknownFacts).toEqual(['university_status']);
  });
});
