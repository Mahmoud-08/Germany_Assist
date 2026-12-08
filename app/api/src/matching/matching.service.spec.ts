import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProfileBody } from '../profile/dto/profile.body';
import { MatchingQuery } from './dto/matching.query';
import { MatchingService } from './matching.service';

const source = {
  url: 'https://example.org/page',
  quote: 'the quote',
  fetchedAt: new Date('2026-10-30'),
};

// A program row as the database returns it for `matchSelect`.
const row = (name: string, over: Record<string, unknown> = {}) => ({
  id: `id-${name}`,
  name,
  degreeType: 'Master',
  areaOfStudy: 'Computer Science',
  category: 'Computer Science',
  specialties: ['Artificial Intelligence'],
  teachingLanguages: ['English'],
  studyModes: ['full_time'],
  startTerms: ['winter'],
  durationSemesters: 4,
  verificationStatus: 'unverified',
  requirementsCheckedAt: null as Date | null,
  requirementsSources: [] as string[],
  stepsCheckedAt: null as Date | null,
  stepsSources: [] as string[],
  extra: null as unknown,
  university: { id: 'u1', name: 'Uni', city: 'Bonn', type: 'university' },
  requirements: [] as unknown[],
  ...over,
});

const gpaRow = (worst: number) => ({
  type: 'gpa',
  status: 'yes',
  isCheckable: true,
  value: { worstAllowedGermanGrade: worst },
  source,
});

// German grade 2.5 on the German scale needs no pass mark.
const student = {
  degree: 'Bachelor of Science (BSc)',
  field: 'Artificial Intelligence',
  university: 'other',
  graduationStatus: 'graduated',
  gradingSystem: 'german',
  gpa: 2.5,
} as ProfileBody;

describe('MatchingService', () => {
  let rows: unknown[];
  let service: MatchingService;

  beforeEach(() => {
    rows = [];
    const prisma = {
      program: { findMany: jest.fn(() => Promise.resolve(rows)) },
    } as unknown as PrismaService;
    service = new MatchingService(prisma);
  });

  it('runs the engine for every program and groups by status', async () => {
    rows = [
      row('Strict', { requirements: [gpaRow(2.0)] }), // 2.5 is worse than 2.0
      row('Open', { requirements: [gpaRow(3.0)] }),
    ];
    const { groups } = await service.match(student);

    expect(groups.not_eligible.map((i) => i.program.name)).toEqual(['Strict']);
    // Everything else the program says is unknown, so it stays partial, never eligible.
    expect(groups.partially_eligible.map((i) => i.program.name)).toEqual([
      'Open',
    ]);
    expect(groups.eligible).toEqual([]);
  });

  it('changing the profile changes the result', async () => {
    rows = [row('HHU', { requirements: [gpaRow(2.5)] })];
    const at25 = await service.match(student);
    const at30 = await service.match({ ...student, gpa: 3.0 });

    expect(at25.groups.partially_eligible).toHaveLength(1);
    expect(at30.groups.not_eligible).toHaveLength(1);
    expect(at30.groups.partially_eligible).toHaveLength(0);
  });

  it('sends the reasons with their source', async () => {
    rows = [row('HHU', { requirements: [gpaRow(2.5)] })];
    const { groups } = await service.match(student);
    const gpa = groups.partially_eligible[0].reasons.find(
      (r) => r.rule === 'gpa',
    );
    expect(gpa?.code).toBe('gpa_met');
    expect(gpa?.source).toEqual(source);
  });

  it('gives the card the same shape as the list page', async () => {
    rows = [
      row('With test', {
        requirements: [
          gpaRow(3.0),
          {
            type: 'admission_test',
            status: 'yes',
            isCheckable: false,
            value: { kind: 'interview' },
            source,
          },
          {
            type: 'admission_test',
            status: 'unknown',
            isCheckable: false,
            value: null,
            source,
          },
        ],
      }),
    ];
    const { groups } = await service.match(student);
    const { program } = groups.partially_eligible[0];

    // Only the confirmed admission test is kept, and the raw requirement rows are not sent.
    expect(program.requirements).toEqual([{ value: { kind: 'interview' } }]);
    expect(program).not.toHaveProperty('fees');
    expect(program.university.name).toBe('Uni');
  });

  it('counts the programs the preferences hide, and leaves them out', async () => {
    rows = [
      row('English', { teachingLanguages: ['English'] }),
      row('German', { teachingLanguages: ['German'] }),
    ];
    const result = await service.match({
      ...student,
      preferences: { languageOfInstruction: 'german_only' },
    });

    expect(result.hiddenByPreferences).toBe(1);
    expect(result.groups.partially_eligible.map((i) => i.program.name)).toEqual(
      ['German'],
    );
  });

  it('treats a fully checked program as complete and sends the evidence', async () => {
    const checkedAt = new Date('2026-10-30');
    const sources = [
      'https://example.org/program',
      'https://example.org/rules.pdf',
    ];
    rows = [
      row('Checked', {
        requirementsCheckedAt: checkedAt,
        requirementsSources: sources,
      }),
      row('Summary only'),
    ];
    const { groups } = await service.match(student);

    // No rows at all: the checked one has nothing required, so every rule is met.
    expect(groups.eligible.map((i) => i.program.name)).toEqual(['Checked']);
    expect(groups.eligible[0].requirementsCheck).toEqual({
      checkedAt,
      sources,
    });
    expect(groups.eligible[0].reasons.map((r) => r.code)).toEqual(
      Array(5).fill('not_listed'),
    );
    // Only the DAAD summary was read: nothing is assumed.
    expect(groups.partially_eligible.map((i) => i.program.name)).toEqual([
      'Summary only',
    ]);
    expect(groups.partially_eligible[0].requirementsCheck).toBeNull();
  });

  it('keeps the two checks apart: only the matching check changes the result', async () => {
    const day = new Date('2026-10-31');
    const pages = ['https://example.org/rules.pdf'];
    rows = [
      // matching check only: eligible, steps not read, one open question about a step
      row('Matching only', {
        requirementsCheckedAt: day,
        requirementsSources: pages,
        extra: { openQuestions: ['Is an essay required?'] },
      }),
      // steps check only: matching still has nothing to go on, so it stays partial
      row('Steps only', { stepsCheckedAt: day, stepsSources: pages }),
    ];
    const { groups } = await service.match(student);

    const matchingOnly = groups.eligible[0];
    expect(matchingOnly.program.name).toBe('Matching only');
    expect(matchingOnly.requirementsCheck).toEqual({
      checkedAt: day,
      sources: pages,
    });
    expect(matchingOnly.stepsCheck).toBeNull();
    expect(matchingOnly.openQuestions).toEqual(['Is an essay required?']);

    const stepsOnly = groups.partially_eligible[0];
    expect(stepsOnly.program.name).toBe('Steps only');
    expect(stepsOnly.requirementsCheck).toBeNull();
    expect(stepsOnly.stepsCheck).toEqual({ checkedAt: day, sources: pages });
    // The card never carries the raw JSON or the check columns.
    expect(stepsOnly.program).not.toHaveProperty('extra');
    expect(stepsOnly.program).not.toHaveProperty('stepsCheckedAt');
  });

  describe('open items', () => {
    const day = new Date('2026-10-31');
    const greRow = {
      type: 'gre',
      status: 'yes',
      isCheckable: true,
      value: null,
      source,
    };

    it('counts what is open per program, by who has to act', async () => {
      // No rows and not fully checked: five rules the program does not state.
      rows = [row('Silent')];
      const { groups } = await service.match(student);
      expect(groups.partially_eligible[0].openItems).toEqual({
        on_you: 0,
        ask_university: 5,
        read_it: 0,
      });
    });

    it('sends programs that wait only for the student first, and counts them', async () => {
      rows = [
        // Fully checked, so every rule with no row is "not listed" (met); only the GRE asks you.
        row('A waits for you', {
          requirementsCheckedAt: day,
          requirementsSources: ['https://example.org/spo'],
          requirements: [greRow],
        }),
        row('Silent'),
      ];
      const result = await service.match(student);

      expect(
        result.groups.partially_eligible.map((i) => i.program.name),
      ).toEqual(['A waits for you', 'Silent']);
      expect(result.groups.partially_eligible[0].openItems).toEqual({
        on_you: 1,
        ask_university: 0,
        read_it: 0,
      });
      expect(result.onlyOnYou).toBe(1);
    });

    it('answering the question removes the open item', async () => {
      rows = [
        row('A', {
          requirementsCheckedAt: day,
          requirementsSources: ['https://example.org/spo'],
          requirements: [greRow],
        }),
      ];
      const answered = await service.match({ ...student, greStatus: 'yes' });
      expect(answered.groups.eligible).toHaveLength(1);
      expect(answered.groups.eligible[0].openItems.on_you).toBe(0);
      expect(answered.onlyOnYou).toBe(0);
    });
  });

  describe('paging', () => {
    const query = (over: Partial<MatchingQuery> = {}) =>
      Object.assign(new MatchingQuery(), over);

    // 5 programs that stay partial, named so they sort in a known order.
    beforeEach(() => {
      rows = ['A', 'B', 'C', 'D', 'E'].map((n) => row(n));
    });

    it('sends the first page of every group and the full totals', async () => {
      const result = await service.match(student, query({ limit: 2 }));
      expect(
        result.groups.partially_eligible.map((i) => i.program.name),
      ).toEqual(['A', 'B']);
      expect(result.totals).toEqual({
        eligible: 0,
        partially_eligible: 5,
        not_eligible: 0,
      });
      expect(result).toMatchObject({ page: 1, limit: 2 });
    });

    it('sends one group at the requested page', async () => {
      const result = await service.match(
        student,
        query({ status: 'partially_eligible', page: 3, limit: 2 }),
      );
      expect(
        result.groups.partially_eligible.map((i) => i.program.name),
      ).toEqual(['E']);
      expect(result.groups.not_eligible).toEqual([]);
      // The totals do not shrink with the page.
      expect(result.totals.partially_eligible).toBe(5);
    });

    it('refuses a page number with no status', async () => {
      await expect(service.match(student, query({ page: 2 }))).rejects.toThrow(
        BadRequestException,
      );
    });

    it('still counts programs the preferences hide, whatever the page', async () => {
      const result = await service.match(
        { ...student, preferences: { languageOfInstruction: 'german_only' } },
        query({ limit: 2 }),
      );
      expect(result.hiddenByPreferences).toBe(5);
      expect(result.totals.partially_eligible).toBe(0);
    });
  });

  it('reports no hidden programs when there are no preferences', async () => {
    rows = [row('A'), row('B')];
    const result = await service.match(student);
    expect(result.hiddenByPreferences).toBe(0);
  });
});
