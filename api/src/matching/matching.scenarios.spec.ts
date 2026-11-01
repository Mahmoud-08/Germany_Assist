import { matchProgram } from './matching.engine';
import {
  Eligibility,
  MatchProfile,
  MatchProgram,
  MatchRequirement,
} from './matching.types';

// MOCK DATA, FOR TESTS ONLY. These four programs are invented: no university, no DAAD page, no
// real rule. They exist to test how the rules combine (above all the MOI letter), because no real
// program in the seed states that it accepts one yet. Never copy them into the seed, the database
// or the UI as if they were facts: the trust rule says every real fact has a source.
const source = {
  url: 'https://example.org/mock-program',
  quote: 'mock quote',
  fetchedAt: new Date('2026-10-30'),
};

const row = (
  type: MatchRequirement['type'],
  status: MatchRequirement['status'],
  value: unknown = null,
): MatchRequirement => ({ type, status, isCheckable: true, value, source });

const ielts65 = [{ test: 'IELTS Academic', overall: 6.5 }];

// Everything except English (and the GRE of mock D) is easy on purpose: German not needed, grade
// limit 2.5, GRE not needed, and the degree must be a CS or Software Engineering field.
const easyRows = (): MatchRequirement[] => [
  row('german_level', 'no'),
  row('gpa', 'yes', { worstAllowedGermanGrade: 2.5 }),
  row('gre', 'no'),
  row('academic_background', 'yes', {
    acceptedFields: ['Computer Science (core)', 'Software Engineering'],
  }),
];
const mock = (...extra: MatchRequirement[]): MatchProgram => ({
  category: 'Computer Science',
  specialties: ['Computer Science (core)'],
  requirements: extra,
});

const MOCKS = {
  // A takes the MOI letter instead of a test.
  A: mock(
    row('english_level', 'yes', {
      cefr: 'B2',
      moiAccepted: true,
      accepted: ielts65,
    }),
    ...easyRows(),
  ),
  // B needs a test and does not take the letter.
  B: mock(
    row('english_level', 'yes', { cefr: 'B2', accepted: ielts65 }),
    ...easyRows(),
  ),
  // C takes the letter for English, but also asks for German A2 (Goethe only).
  C: mock(
    row('english_level', 'yes', {
      cefr: 'B2',
      moiAccepted: true,
      accepted: ielts65,
    }),
    row('german_level', 'yes', {
      cefr: 'A2',
      accepted: [{ test: 'Goethe-Zertifikat', level: 'A2' }],
    }),
    row('gpa', 'yes', { worstAllowedGermanGrade: 2.5 }),
    row('gre', 'no'),
    row('academic_background', 'yes', {
      acceptedFields: ['Computer Science (core)'],
    }),
  ),
  // D takes the letter, and also asks for a GRE.
  D: mock(
    row('english_level', 'yes', {
      cefr: 'B2',
      moiAccepted: true,
      accepted: ielts65,
    }),
    row('german_level', 'no'),
    row('gpa', 'yes', { worstAllowedGermanGrade: 2.5 }),
    row('gre', 'yes'),
    row('academic_background', 'yes', {
      acceptedFields: ['Computer Science (core)'],
    }),
  ),
};

// Grade 3.0 with pass mark 2.0 is German 2.5: exactly the mock limit.
const student = (extra: MatchProfile): MatchProfile => ({
  field: 'Computer Science (core)',
  gradingSystem: 'gpa_4',
  gpa: 3,
  minPassGrade: 2,
  greStatus: 'yes',
  ...extra,
});
const ielts = (score: number) => ({ english: { test: 'ielts', score } });

const E: Eligibility = 'eligible';
const P: Eligibility = 'partially_eligible';
const N: Eligibility = 'not_eligible';

// [who the student is, their profile, expected status for mock A, B, C, D]
const SCENARIOS: Array<[string, MatchProfile, Eligibility[]]> = [
  [
    'studied in Arabic, IELTS 7: the test is enough for A and B',
    student({ taughtInEnglish: 'no', ...ielts(7) }),
    [E, E, P, E],
  ],
  [
    'studied in English, no test: the letter makes A and D eligible, B needs a test',
    student({ taughtInEnglish: 'yes' }),
    [E, P, P, E],
  ],
  [
    'studied in Arabic, no test yet: nobody can be decided',
    student({ taughtInEnglish: 'no' }),
    [P, P, P, P],
  ],
  [
    'studied in Arabic, IELTS 5.5: too low everywhere, and no letter to fall back on',
    student({ taughtInEnglish: 'no', ...ielts(5.5) }),
    [N, N, N, N],
  ],
  [
    'studied in English, IELTS 5.5: the letter rescues A, C, D but not B',
    student({ taughtInEnglish: 'yes', ...ielts(5.5) }),
    [E, N, P, E],
  ],
  [
    'unsure if taught in English, IELTS 5.5: A, C, D stay open, B is a fail',
    student({ taughtInEnglish: 'unknown', ...ielts(5.5) }),
    [P, N, P, P],
  ],
  [
    'did not answer the MOI question, no test: same as unsure',
    student({}),
    [P, P, P, P],
  ],
  [
    'studied in English, no test, Goethe A2: C is eligible too',
    student({ taughtInEnglish: 'yes', german: { test: 'goethe', cefr: 'A2' } }),
    [E, P, E, E],
  ],
  [
    'studied in English, no test, GRE not known: only D (which asks a GRE) stays open',
    student({ taughtInEnglish: 'yes', greStatus: 'unknown' }),
    [E, P, P, P],
  ],
  [
    'grade below the pass mark: not eligible everywhere, letter or not',
    student({ taughtInEnglish: 'yes', gpa: 1.5, ...ielts(7) }),
    [N, N, N, N],
  ],
];

describe('mock programs (invented, tests only)', () => {
  it.each(SCENARIOS)('%s', (_name, profile, expected) => {
    const statuses = Object.values(MOCKS).map(
      (program) => matchProgram(profile, program).status,
    );
    expect(statuses).toEqual(expected);
  });

  it('says why: the letter, the test, or the gap', () => {
    const englishCode = (profile: MatchProfile, program: MatchProgram) =>
      matchProgram(profile, program).reasons.find((r) => r.rule === 'english')!;

    expect(
      englishCode(student({ taughtInEnglish: 'yes' }), MOCKS.A),
    ).toMatchObject({
      outcome: 'met',
      code: 'moi_met',
      source,
    });
    expect(
      englishCode(student({ taughtInEnglish: 'yes', ...ielts(7) }), MOCKS.A)
        .code,
    ).toBe('score_met'); // a passing test is still the reason shown
    expect(englishCode(student({ taughtInEnglish: 'yes' }), MOCKS.B).code).toBe(
      'no_certificate', // B does not take the letter
    );
    const waived = englishCode(
      student({ taughtInEnglish: 'unknown', ...ielts(5.5) }),
      MOCKS.A,
    );
    expect(waived).toMatchObject({
      outcome: 'unknown',
      code: 'exemption_possible',
      values: { required: 6.5, yours: 5.5 },
    });
    expect(waived.message).toContain('MOI');
  });
});

// GM-26d: still mock data. A program that names its accepted fields and lets the board decide on
// the rest, with no credits row, can be eligible for a student on the list and stays open off it.
describe('a mock program with a field list and "the board decides"', () => {
  const named: MatchProgram = {
    ...mock(
      row('english_level', 'yes', { cefr: 'B2', accepted: ielts65 }),
      row('german_level', 'no'),
      row('gpa', 'yes', { worstAllowedGermanGrade: 2.5 }),
      row('gre', 'no'),
      row('academic_background', 'yes', {
        acceptedFields: ['Computer Science (core)', 'Artificial Intelligence'],
        boardDecides: true,
      }),
    ),
  };

  it('is eligible for a student whose field is on the list', () => {
    expect(
      matchProgram(
        student({ fieldCategory: 'Computer Science', ...ielts(7) }),
        named,
      ).status,
    ).toBe(E);
  });

  it('stays partial, not failed, for a field that is not on the list', () => {
    const result = matchProgram(
      student({
        fieldCategory: 'Engineering',
        field: 'Civil Engineering',
        ...ielts(7),
      }),
      named,
    );
    expect(result.status).toBe(P);
    expect(result.reasons.find((r) => r.rule === 'degree_field')?.code).toBe(
      'field_board_decides',
    );
  });
});

// GM-26b: still mock data. A program whose FULL requirement list was read and lists only an English
// letter and a grade limit: German, GRE and degree field are not on it, so they are not required.
describe('a fully checked mock program', () => {
  const checked: MatchProgram = {
    ...mock(
      row('english_level', 'yes', {
        cefr: 'B2',
        moiAccepted: true,
        accepted: ielts65,
      }),
      row('gpa', 'yes', { worstAllowedGermanGrade: 2.5 }),
    ),
    requirementsComplete: true,
  };
  const status = (profile: MatchProfile, p: MatchProgram) =>
    matchProgram(profile, p).status;

  it('is eligible when the listed rows are met and the unlisted ones are not required', () => {
    const result = matchProgram(student({ taughtInEnglish: 'yes' }), checked);
    expect(result.status).toBe(E);
    for (const rule of ['german', 'gre', 'degree_field']) {
      expect(result.reasons.find((r) => r.rule === rule)).toMatchObject({
        outcome: 'met',
        code: 'not_listed',
      });
    }
  });

  it('stays partial when it was not fully checked', () => {
    const unchecked = { ...checked, requirementsComplete: false };
    expect(status(student({ taughtInEnglish: 'yes' }), unchecked)).toBe(P);
  });

  it('is not eligible over the grade limit', () => {
    // GPA 2.5 with pass mark 2.0 is German 3.25, worse than the 2.5 limit.
    expect(status(student({ taughtInEnglish: 'yes', gpa: 2.5 }), checked)).toBe(
      N,
    );
  });

  it('is partial while the English answer is open', () => {
    expect(status(student({}), checked)).toBe(P);
  });
});

// GM-26b: a mock program that asks for German A2 only after admission.
describe('a mock program with German A2 due after admission', () => {
  const later: MatchProgram = {
    ...mock(
      row('english_level', 'yes', { cefr: 'B2', accepted: ielts65 }),
      row('german_level', 'yes', { cefr: 'A2', submitLater: true }),
      row('gpa', 'yes', { worstAllowedGermanGrade: 2.5 }),
      row('gre', 'no'),
      row('academic_background', 'yes', {
        acceptedFields: ['Computer Science (core)'],
      }),
    ),
  };

  it('is eligible for a student with IELTS 7 and no German test', () => {
    expect(matchProgram(student(ielts(7)), later).status).toBe(E);
  });

  it('still fails a student whose English is too low', () => {
    expect(matchProgram(student(ielts(5.5)), later).status).toBe(N);
  });
});
