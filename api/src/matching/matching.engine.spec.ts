import { programs as seed, SeedProgram } from '../../prisma/seed/programs';
import { deriveTopics } from '../programs/taxonomy';
import { matchProgram } from './matching.engine';
import {
  MatchProfile,
  MatchProgram,
  MatchRequirement,
  MatchResult,
  RuleName,
} from './matching.types';

const source = {
  url: 'https://example.org/program',
  quote: 'the quote',
  fetchedAt: new Date('2026-10-30'),
};

// Small builders so each test shows only what it is about.
const req = (
  type: MatchRequirement['type'],
  status: MatchRequirement['status'],
  extra: Partial<MatchRequirement> = {},
): MatchRequirement => ({
  type,
  status,
  isCheckable: true,
  value: null,
  source,
  ...extra,
});

const program = (
  requirements: MatchRequirement[] = [],
  extra: Partial<MatchProgram> = {},
): MatchProgram => ({
  category: 'Computer Science',
  specialties: ['Artificial Intelligence'],
  requirements,
  ...extra,
});

// Grade 3.0 with pass mark 2.0 is German 2.5.
const student: MatchProfile = {
  field: 'Artificial Intelligence',
  gradingSystem: 'gpa_4',
  gpa: 3,
  minPassGrade: 2,
  english: { test: 'ielts', score: 7 },
  greStatus: 'yes',
};

const ielts6 = {
  cefr: 'B2',
  accepted: [{ test: 'IELTS Academic', overall: 6 }],
};

const reasons = (result: MatchResult, rule: RuleName) =>
  result.reasons.filter((r) => r.rule === rule);
const codes = (result: MatchResult, rule: RuleName) =>
  reasons(result, rule).map((r) => r.code);

describe('matchProgram', () => {
  describe('the shared table (every rule)', () => {
    it('says unknown when the program has no row at all, with no source', () => {
      const result = matchProgram(student, program());
      expect(reasons(result, 'gre')).toEqual([
        expect.objectContaining({ outcome: 'unknown', code: 'not_stated' }),
      ]);
      expect(reasons(result, 'gre')[0].source).toBeUndefined();
    });

    it('says unknown when the row exists but its status is unknown', () => {
      const result = matchProgram(
        student,
        program([req('english_level', 'unknown', { value: ielts6 })]),
      );
      expect(codes(result, 'english')).toEqual(['not_stated']);
    });

    it('says met when the program does not require it', () => {
      const result = matchProgram(
        { ...student, english: undefined },
        program([req('english_level', 'no')]),
      );
      expect(reasons(result, 'english')[0]).toMatchObject({
        outcome: 'met',
        code: 'not_required',
      });
    });

    it('says unknown, never met, for a required row we cannot check', () => {
      const result = matchProgram(
        student,
        program([req('gre', 'yes', { isCheckable: false })]),
      );
      expect(codes(result, 'gre')).toEqual(['check_manually']);
    });

    it('carries the source of the row it judged', () => {
      const result = matchProgram(
        student,
        program([req('english_level', 'yes', { value: ielts6 })]),
      );
      expect(reasons(result, 'english')[0].source).toBe(source);
    });

    it('gives one reason per row, in the order english, german, grade, GRE, field', () => {
      const result = matchProgram(student, program());
      expect(result.reasons.map((r) => r.rule)).toEqual([
        'english',
        'german',
        'gpa',
        'gre',
        'degree_field',
      ]);
    });
  });

  describe('english and german level', () => {
    it('uses the English certificate for english rows and the German one for german rows', () => {
      const result = matchProgram(
        { ...student, german: { test: 'goethe', cefr: 'A1' } },
        program([
          req('english_level', 'yes', { value: ielts6 }),
          req('german_level', 'yes', {
            value: {
              cefr: 'A2',
              accepted: [{ test: 'Goethe-Zertifikat', level: 'A2' }],
            },
          }),
        ]),
      );
      expect(codes(result, 'english')).toEqual(['score_met']);
      expect(codes(result, 'german')).toEqual(['level_low']);
      expect(result.status).toBe('not_eligible');
    });

    it('is unknown, not a failure, when the student has no certificate yet', () => {
      const result = matchProgram(
        { ...student, english: undefined },
        program([req('english_level', 'yes', { value: ielts6 })]),
      );
      expect(codes(result, 'english')).toEqual(['no_certificate']);
      expect(result.status).toBe('partially_eligible');
    });
  });

  describe('medium-of-instruction letter', () => {
    const moiProgram = () =>
      program([
        req('english_level', 'yes', {
          value: { ...ielts6, moiAccepted: true },
        }),
        req('german_level', 'no'),
        req('gpa', 'yes', { value: { worstAllowedGermanGrade: 2.5 } }),
        req('gre', 'no'),
        req('academic_background', 'no'),
      ]);
    const noTest = { ...student, english: undefined };

    it('makes a student with no test eligible when the program takes the letter and the bachelor was taught in English', () => {
      const result = matchProgram(
        { ...noTest, taughtInEnglish: 'yes' },
        moiProgram(),
      );
      expect(codes(result, 'english')).toEqual(['moi_met']);
      expect(result.status).toBe('eligible');
    });

    it('keeps the same student partially eligible when they have not said', () => {
      const result = matchProgram(noTest, moiProgram());
      expect(codes(result, 'english')).toEqual(['no_certificate']);
      expect(result.status).toBe('partially_eligible');
    });

    it('changes nothing for a program that does not take the letter', () => {
      const p = program([req('english_level', 'yes', { value: ielts6 })]);
      const result = matchProgram({ ...noTest, taughtInEnglish: 'yes' }, p);
      expect(codes(result, 'english')).toEqual(['no_certificate']);
    });
  });

  describe('grade (GPA)', () => {
    const limit = (worst: number) =>
      program([
        req('gpa', 'yes', { value: { worstAllowedGermanGrade: worst } }),
      ]);

    it('meets a limit the converted grade is exactly on', () => {
      const result = matchProgram(student, limit(2.5));
      expect(reasons(result, 'gpa')[0]).toMatchObject({
        outcome: 'met',
        code: 'gpa_met',
        values: { required: 2.5, yours: 2.5 },
      });
    });

    it('fails one step over the limit', () => {
      const result = matchProgram(student, limit(2.4));
      expect(reasons(result, 'gpa')[0]).toMatchObject({
        outcome: 'not_met',
        code: 'gpa_too_low',
      });
      expect(result.status).toBe('not_eligible');
    });

    it('compares a German-scale grade as it is', () => {
      const german = { ...student, gradingSystem: 'german' as const, gpa: 1.7 };
      expect(codes(matchProgram(german, limit(2.5)), 'gpa')).toEqual([
        'gpa_met',
      ]);
      expect(
        codes(matchProgram({ ...german, gpa: 3.3 }, limit(2.5)), 'gpa'),
      ).toEqual(['gpa_too_low']);
    });

    it('is unknown when the student gave no grade', () => {
      const result = matchProgram({ ...student, gpa: undefined }, limit(2.5));
      expect(codes(result, 'gpa')).toEqual(['grade_missing']);
    });

    it('is unknown when the pass mark is missing, because the grade cannot be converted', () => {
      const result = matchProgram(
        { ...student, minPassGrade: undefined },
        limit(2.5),
      );
      expect(reasons(result, 'gpa')[0]).toMatchObject({
        outcome: 'unknown',
        code: 'grade_not_converted',
      });
    });

    it('is unknown when the row is not a German grade limit', () => {
      const result = matchProgram(
        student,
        program([req('gpa', 'yes', { value: { summary: 'a good grade' } })]),
      );
      expect(codes(result, 'gpa')).toEqual(['cannot_compare']);
    });

    it('fails every program when the grade is below the pass mark, even with no grade row', () => {
      const failed = { ...student, gpa: 1.5 }; // pass mark is 2.0
      const result = matchProgram(failed, program());
      expect(reasons(result, 'gpa')).toEqual([
        expect.objectContaining({ outcome: 'not_met', code: 'degree_failed' }),
      ]);
      expect(reasons(result, 'gpa')[0].source).toBeUndefined();
      expect(result.status).toBe('not_eligible');
    });

    it('fails a German grade above 4.0 the same way', () => {
      const result = matchProgram(
        {
          ...student,
          gradingSystem: 'german',
          gpa: 4.5,
          minPassGrade: undefined,
        },
        program(),
      );
      expect(codes(result, 'gpa')).toEqual(['degree_failed']);
    });
  });

  describe('GRE', () => {
    const needsGre = program([req('gre', 'yes')]);

    it('is met when the student has a GRE score', () => {
      expect(codes(matchProgram(student, needsGre), 'gre')).toEqual([
        'gre_have',
      ]);
    });

    it('is unknown, not a failure, when the student has none yet', () => {
      const result = matchProgram({ ...student, greStatus: 'no' }, needsGre);
      expect(reasons(result, 'gre')[0]).toMatchObject({
        outcome: 'unknown',
        code: 'gre_missing',
      });
    });

    it('is unknown when the student is unsure or did not answer', () => {
      for (const greStatus of ['unknown', undefined] as const) {
        const result = matchProgram({ ...student, greStatus }, needsGre);
        expect(codes(result, 'gre')).toEqual(['gre_unknown']);
      }
    });

    it('is met when the program does not ask for one', () => {
      const result = matchProgram(
        { ...student, greStatus: 'no' },
        program([req('gre', 'no')]),
      );
      expect(codes(result, 'gre')).toEqual(['not_required']);
    });
  });

  describe('degree field', () => {
    const accepts = (...acceptedFields: string[]) =>
      program([
        req('academic_background', 'yes', { value: { acceptedFields } }),
      ]);

    it('stays "check manually" for free text, like all the seeded programs', () => {
      const result = matchProgram(
        student,
        program([
          req('academic_background', 'yes', {
            isCheckable: false,
            value: { summary: 'a related degree' },
          }),
        ]),
      );
      expect(codes(result, 'degree_field')).toEqual(['check_manually']);
    });

    it('is met when the program lists the student field', () => {
      const result = matchProgram(
        student,
        accepts('Artificial Intelligence', 'Data Science'),
      );
      expect(reasons(result, 'degree_field')[0]).toMatchObject({
        outcome: 'met',
        code: 'field_accepted',
      });
    });

    it('fails when the program lists fields and the student is in none', () => {
      const result = matchProgram(student, accepts('Electrical Engineering'));
      expect(reasons(result, 'degree_field')[0]).toMatchObject({
        outcome: 'not_met',
        code: 'field_not_accepted',
      });
      expect(result.status).toBe('not_eligible');
    });

    it('is unknown when the student field is Other or missing', () => {
      for (const field of ['Other', undefined]) {
        const result = matchProgram(
          { ...student, field },
          accepts('Civil Engineering'),
        );
        expect(codes(result, 'degree_field')).toEqual(['field_unknown']);
      }
    });

    it('is unknown when a checkable row has no list of fields', () => {
      const result = matchProgram(
        student,
        program([
          req('academic_background', 'yes', { value: { summary: 'x' } }),
        ]),
      );
      expect(codes(result, 'degree_field')).toEqual(['cannot_compare']);
    });

    it('keeps one manual row from being hidden by a row that is met', () => {
      const result = matchProgram(
        student,
        program([
          req('academic_background', 'yes', {
            value: { acceptedFields: ['Artificial Intelligence'] },
          }),
          req('academic_background', 'yes', { isCheckable: false }),
        ]),
      );
      expect(codes(result, 'degree_field')).toEqual([
        'field_accepted',
        'check_manually',
      ]);
    });
  });

  describe('fieldFit (information only)', () => {
    const fit = (field: string | undefined, p: MatchProgram = program()) =>
      matchProgram({ ...student, field }, p).fieldFit;

    it('is same_specialty when the program lists the student field', () => {
      expect(fit('Artificial Intelligence')).toBe('same_specialty');
    });

    it('is same_category inside Computer Science or inside Engineering', () => {
      expect(fit('Data Science')).toBe('same_category');
      expect(
        fit(
          'Civil Engineering',
          program([], { category: 'Engineering', specialties: ['Mining'] }),
        ),
      ).toBe('same_category');
    });

    it('is different across the two categories', () => {
      expect(fit('Civil Engineering')).toBe('different');
    });

    it('is unknown for Other, no field, or a program without a category', () => {
      expect(fit('Other')).toBe('unknown');
      expect(fit(undefined)).toBe('unknown');
      expect(
        fit('Data Science', program([], { category: null, specialties: [] })),
      ).toBe('unknown');
    });

    it('never changes the status', () => {
      const everythingMet = program([req('gre', 'no')]);
      const result = matchProgram(
        { ...student, field: 'Civil Engineering' },
        everythingMet,
      );
      expect(result.fieldFit).toBe('different');
      expect(
        result.reasons.every((r) => r.rule !== 'gre' || r.outcome === 'met'),
      ).toBe(true);
    });
  });

  describe('status from mixed outcomes', () => {
    // A program where every rule is checkable and met for `student`.
    const allMet = () =>
      program([
        req('english_level', 'yes', { value: ielts6 }),
        req('german_level', 'no'),
        req('gpa', 'yes', { value: { worstAllowedGermanGrade: 2.5 } }),
        req('gre', 'no'),
        req('academic_background', 'no'),
      ]);

    it('is eligible only when every reason is met', () => {
      const result = matchProgram(student, allMet());
      expect(result.status).toBe('eligible');
      expect(result.reasons.every((r) => r.outcome === 'met')).toBe(true);
    });

    it('is partially eligible when the rest is met but one reason is unknown', () => {
      const p = allMet();
      p.requirements[3] = req('gre', 'yes'); // GRE asked, student is unsure
      const result = matchProgram({ ...student, greStatus: 'unknown' }, p);
      expect(result.status).toBe('partially_eligible');
    });

    it('is not eligible when one reason fails, even next to unknowns', () => {
      const p = allMet();
      p.requirements[3] = req('gre', 'yes');
      const result = matchProgram(
        {
          ...student,
          greStatus: 'unknown',
          english: { test: 'ielts', score: 5 },
        },
        p,
      );
      expect(codes(result, 'gre')).toEqual(['gre_unknown']);
      expect(result.status).toBe('not_eligible');
    });

    it('is partially eligible, never decided, when everything is unknown', () => {
      const result = matchProgram({}, program());
      expect(result.status).toBe('partially_eligible');
      expect(result.reasons.every((r) => r.outcome === 'unknown')).toBe(true);
    });

    it('is partially eligible for an empty profile against real-looking rows', () => {
      const result = matchProgram(
        {},
        program([
          req('english_level', 'yes', { value: ielts6 }),
          req('gpa', 'yes', { value: { worstAllowedGermanGrade: 2.5 } }),
        ]),
      );
      expect(result.status).toBe('partially_eligible');
    });
  });
});

// The five programs we really have, run through the engine with no database. This is the
// check that the rules do something sensible on real DAAD data, not just on test objects.
describe('matchProgram on the seeded programs', () => {
  const fromSeed = (p: SeedProgram): MatchProgram => {
    const topics = deriveTopics({
      name: p.program.name,
      subjectGroup: p.program.subjectGroup,
      areaOfStudy: p.program.areaOfStudy,
    });
    return {
      category: topics.category,
      specialties: topics.specialties,
      requirements: p.requirements.map((r) => ({
        type: r.type,
        status: r.status,
        isCheckable: r.isCheckable,
        value: r.value ?? null,
        source: {
          url: p.sourceUrl,
          quote: r.quote,
          fetchedAt: source.fetchedAt,
        },
      })),
    };
  };
  // DAAD ref -> program: BTU 8322, Bonn 11006, HHU 6937, OTH 8977, Deggendorf 7124
  const run = (profile: MatchProfile) =>
    Object.fromEntries(
      seed.map((p) => [p.program.daadRef, matchProgram(profile, fromSeed(p))]),
    );
  const statuses = (profile: MatchProfile) =>
    Object.fromEntries(
      Object.entries(run(profile)).map(([ref, r]) => [ref, r.status]),
    );

  // Grade 3.0 with pass mark 2.0 is German 2.5.
  const base: MatchProfile = {
    field: 'Computer Science (core)',
    gradingSystem: 'gpa_4',
    gpa: 3,
    minPassGrade: 2,
    english: { test: 'ielts', score: 6.5 },
  };

  it('has the five programs', () => {
    expect(Object.keys(run(base)).sort()).toEqual(
      ['11006', '6937', '7124', '8322', '8977'].sort(),
    );
  });

  it('IELTS 6.5: nobody can be fully eligible, because grade, GRE and field are never all checkable', () => {
    expect(Object.values(statuses(base))).toEqual(
      Array(5).fill('partially_eligible'),
    );
  });

  it('IELTS 5.5: HHU and OTH ask IELTS 6 and have no exemption, so they are not eligible', () => {
    const s = statuses({ ...base, english: { test: 'ielts', score: 5.5 } });
    expect(s).toEqual({
      '8322': 'partially_eligible', // BTU asks 6 but lists exemptions
      '11006': 'partially_eligible', // Bonn asks 7 but lists exemptions
      '6937': 'not_eligible',
      '8977': 'not_eligible',
      '7124': 'partially_eligible', // Deggendorf asks 5.5
    });
  });

  it('shows an exemption as unknown with the numbers still in the message', () => {
    const btu = run({ ...base, english: { test: 'ielts', score: 5.5 } })[
      '8322'
    ];
    expect(btu.reasons.find((r) => r.rule === 'english')).toMatchObject({
      outcome: 'unknown',
      code: 'exemption_possible',
      values: { required: 6, yours: 5.5 },
    });
  });

  it('GPA 2.5 with pass mark 2.0 is German 3.2: only HHU (limit 2.5) rejects it', () => {
    const s = statuses({ ...base, gpa: 2.5 });
    expect(s['6937']).toBe('not_eligible');
    expect(
      Object.entries(s)
        .filter(([ref]) => ref !== '6937')
        .map(([, status]) => status),
    ).toEqual(Array(4).fill('partially_eligible'));
    const hhu = run({ ...base, gpa: 2.5 })['6937'];
    const gpa = hhu.reasons.find((r) => r.rule === 'gpa')!;
    expect(gpa).toMatchObject({ code: 'gpa_too_low' });
    expect(gpa.source?.quote).toContain('must not be below 2.5');
  });

  it('a grade below the pass mark is not eligible everywhere', () => {
    expect(Object.values(statuses({ ...base, gpa: 1.5 }))).toEqual(
      Array(5).fill('not_eligible'),
    );
  });

  it('OTH asks for German A2 and the student has no German test: unknown, not a failure', () => {
    const oth = run(base)['8977'];
    expect(oth.reasons.find((r) => r.rule === 'german')).toMatchObject({
      outcome: 'unknown',
      code: 'no_certificate',
    });
  });
});

// GM-26b: a requirement the program's FULL list does not mention is "not required".
describe('requirementsComplete', () => {
  const checked = (rows: MatchRequirement[] = []) =>
    program(rows, { requirementsComplete: true });
  const RULES: RuleName[] = ['english', 'german', 'gpa', 'gre', 'degree_field'];

  it('a checked program with no rows meets every rule, with no source', () => {
    const result = matchProgram(student, checked());
    for (const rule of RULES) {
      expect(reasons(result, rule)).toEqual([
        expect.objectContaining({ outcome: 'met', code: 'not_listed' }),
      ]);
      expect(reasons(result, rule)[0].source).toBeUndefined();
    }
    expect(result.status).toBe('eligible');
  });

  it('the same program not checked (or flag false) stays unknown', () => {
    for (const p of [program(), program([], { requirementsComplete: false })]) {
      const result = matchProgram(student, p);
      for (const rule of RULES)
        expect(codes(result, rule)).toEqual(['not_stated']);
      expect(result.status).toBe('partially_eligible');
    }
  });

  it('a row the researcher entered as unknown stays unknown', () => {
    const result = matchProgram(
      student,
      checked([req('english_level', 'unknown', { value: ielts6 })]),
    );
    expect(codes(result, 'english')).toEqual(['not_stated']);
    expect(codes(result, 'gre')).toEqual(['not_listed']);
    expect(result.status).toBe('partially_eligible');
  });

  it('a row that is listed is still judged on its own', () => {
    const result = matchProgram(
      student, // German grade 2.5
      checked([req('gpa', 'yes', { value: { worstAllowedGermanGrade: 2.0 } })]),
    );
    expect(codes(result, 'gpa')).toEqual(['gpa_too_low']);
    expect(codes(result, 'gre')).toEqual(['not_listed']);
    expect(result.status).toBe('not_eligible');
  });

  it('a failed degree is still not eligible on a checked program', () => {
    const result = matchProgram({ ...student, gpa: 1.5 }, checked());
    expect(codes(result, 'gpa')).toEqual(['degree_failed']);
    expect(result.status).toBe('not_eligible');
  });

  it('does not change how close the field is', () => {
    expect(matchProgram(student, checked()).fieldFit).toBe('same_specialty');
  });
});
