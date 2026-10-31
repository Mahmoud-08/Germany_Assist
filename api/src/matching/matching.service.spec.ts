import { PrismaService } from '../prisma/prisma.service';
import { ProfileBody } from '../profile/dto/profile.body';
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

  it('reports no hidden programs when there are no preferences', async () => {
    rows = [row('A'), row('B')];
    const result = await service.match(student);
    expect(result.hiddenByPreferences).toBe(0);
  });
});
