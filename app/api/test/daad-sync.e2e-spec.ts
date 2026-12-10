import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { ParsedProgram } from '../src/daad/daad.parser';
import { hashAdmissionText, Reading } from '../src/daad/daad.reading';
import { syncDaadProgram } from '../src/daad/daad.sync';
import { ProgramTopics } from '../src/daad/daad.topics';

// The DAAD sync on the real test database (GM-28d). Uses its own daadRefs (99000xx) and deletes
// them afterwards, so the other e2e files still see exactly the 5 seeded programs.
const REF_PLAIN = 9900001;
const REF_PROTECTED = 9900002;
const REF_READ = 9900003;
const REFS = [String(REF_PLAIN), String(REF_PROTECTED), String(REF_READ)];

const topics: ProgramTopics = {
  category: 'Engineering',
  specialties: [],
  subjectGroup: 'Engineering Sciences',
  areaOfStudy: 'Mechanical Engineering',
  subjects: [],
  universityType: 'university',
  unmapped: [],
};

const parsed = (tuitionAmount: string): ParsedProgram => ({
  name: 'Sync Test Program',
  universityName: 'Sync Test University',
  universityCity: 'Testhausen',
  edition: '2026/2027',
  degreeType: "Master's",
  teachingLanguages: ['English'],
  studyModes: ['full-time'],
  startTerms: ['winter'],
  durationSemesters: 4,
  officialUrl: 'https://example.org/program',
  universityWebsite: 'https://example.org',
  extra: {},
  quote: 'Teaching language: English',
  fees: [
    {
      kind: 'tuition',
      status: 'yes',
      applicantGroup: 'non_eu',
      amount: tuitionAmount,
      currency: 'EUR',
      isApproximate: false,
      per: 'semester',
      quote: `Tuition fees: ${tuitionAmount} EUR per semester`,
    },
  ],
  requirements: [],
  deadlines: [],
  admissionText: null,
  problems: [],
});

describe('syncDaadProgram (e2e, test database)', () => {
  let prisma: PrismaClient;

  const input = (id: number, amount: string) => ({
    id,
    url: `https://example.org/daad/${id}`,
    fetchedAt: new Date('2026-12-02T10:00:00Z'),
    contentHash: `hash-${amount}`,
    parsed: parsed(amount),
    topics,
  });

  const tuitionOf = async (ref: number) =>
    (
      await prisma.fee.findFirstOrThrow({
        where: { program: { daadRef: String(ref) }, kind: 'tuition' },
      })
    ).amount?.toString();

  const cleanUp = async () => {
    const programs = await prisma.program.findMany({
      where: { daadRef: { in: REFS } },
      select: {
        id: true,
        sourceId: true,
        universityId: true,
        fees: { select: { sourceId: true } },
        requirements: { select: { sourceId: true } },
      },
    });
    const ids = programs.map((p) => p.id);
    await prisma.fee.deleteMany({ where: { programId: { in: ids } } });
    await prisma.requirement.deleteMany({ where: { programId: { in: ids } } });
    await prisma.program.deleteMany({ where: { id: { in: ids } } });
    await prisma.source.deleteMany({
      where: {
        id: {
          in: programs.flatMap((p) => [
            p.sourceId,
            ...p.fees.map((f) => f.sourceId),
            ...p.requirements.map((r) => r.sourceId),
          ]),
        },
      },
    });
    await prisma.university.deleteMany({
      where: { name: 'Sync Test University' },
    });
  };

  beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
    await cleanUp();
  });

  afterAll(async () => {
    await cleanUp();
    await prisma.$disconnect();
  });

  it('creates, then updates an unprotected program in place', async () => {
    expect(await syncDaadProgram(prisma, input(REF_PLAIN, '1500'))).toBe(
      'created',
    );
    const before = await prisma.program.findUniqueOrThrow({
      where: { daadRef: String(REF_PLAIN) },
    });

    expect(await syncDaadProgram(prisma, input(REF_PLAIN, '1800'))).toBe(
      'updated',
    );
    expect(await tuitionOf(REF_PLAIN)).toBe('1800');
    // Same row, so saved shortlists still point at it.
    const after = await prisma.program.findUniqueOrThrow({
      where: { daadRef: String(REF_PLAIN) },
    });
    expect(after.id).toBe(before.id);
  });

  it('never touches a program whose requirements were checked', async () => {
    await syncDaadProgram(prisma, input(REF_PROTECTED, '1500'));
    await prisma.program.update({
      where: { daadRef: String(REF_PROTECTED) },
      data: { requirementsCheckedAt: new Date() },
    });

    expect(await syncDaadProgram(prisma, input(REF_PROTECTED, '9999'))).toBe(
      'skipped_protected',
    );
    expect(await tuitionOf(REF_PROTECTED)).toBe('1500');
  });

  // GM-65: the university's homepage is stored on create, filled in when missing, never replaced.
  it("stores the university's homepage, fills an empty one, keeps an existing one", async () => {
    await syncDaadProgram(prisma, input(REF_PLAIN, '1500'));
    const where = { name: 'Sync Test University', city: 'Testhausen' };
    const websiteOf = async () =>
      (await prisma.university.findFirstOrThrow({ where })).website;
    expect(await websiteOf()).toBe('https://example.org');

    await prisma.university.updateMany({ where, data: { website: null } });
    await syncDaadProgram(prisma, input(REF_PLAIN, '1500'));
    expect(await websiteOf()).toBe('https://example.org');

    await prisma.university.updateMany({
      where,
      data: { website: 'https://entered-by-hand.example' },
    });
    await syncDaadProgram(prisma, input(REF_PLAIN, '1500'));
    expect(await websiteOf()).toBe('https://entered-by-hand.example');
  });

  // GM-28e: a reading of the admission text is applied on every sync, and dropped when DAAD changes
  // the text.
  describe('with a reading of the admission text', () => {
    const TEXT =
      "Bachelor's degree in electrical engineering or a related field. Final grade 2.3 or better (German grading system). GRE recommended.";
    const withText = (text: string): ParsedProgram => ({
      ...parsed('1500'),
      admissionText: text,
      requirements: [
        {
          type: 'academic_background',
          status: 'yes',
          isCheckable: false,
          quote: text.slice(0, 60),
        },
        {
          type: 'gpa',
          status: 'unknown',
          isCheckable: false,
          value: { mentionedOnPage: true },
          quote: 'Final grade 2.3 or better (German grading system).',
        },
      ],
    });
    const reading: Reading = {
      daadRef: REF_READ,
      admissionTextHash: hashAdmissionText(TEXT),
      readBy: 'test',
      readAt: '2026-12-07',
      grade: {
        status: 'yes',
        quote: 'Final grade 2.3 or better',
        asWritten: '2.3 or better',
        worstAllowedGermanGrade: 2.3,
      },
      gre: { status: 'no', quote: 'GRE recommended.', strength: 'recommended' },
      degreeField: {
        quote:
          "Bachelor's degree in electrical engineering or a related field.",
        fieldsAsWritten: ['electrical engineering'],
        acceptedFields: ['Electrical Engineering'],
        listIsExhaustive: false,
        boardDecides: false,
      },
      ects: null,
      admissionTests: [],
      note: null,
    };
    const sync = (text: string) =>
      syncDaadProgram(prisma, {
        ...input(REF_READ, '1500'),
        parsed: withText(text),
        reading,
      });
    const rows = () =>
      prisma.requirement.findMany({
        where: { program: { daadRef: String(REF_READ) } },
        orderBy: { type: 'asc' },
        select: {
          type: true,
          status: true,
          isCheckable: true,
          value: true,
          source: { select: { quote: true } },
        },
      });

    it('stores the rows the reading gives, each with its own quote', async () => {
      await sync(TEXT);
      expect(await rows()).toEqual([
        {
          type: 'academic_background',
          status: 'yes',
          isCheckable: true,
          value: {
            fieldsAsWritten: ['electrical engineering'],
            acceptedFields: ['Electrical Engineering'],
            listIsExhaustive: false,
            boardDecides: true,
          },
          source: {
            quote:
              "Bachelor's degree in electrical engineering or a related field.",
          },
        },
        {
          type: 'gpa',
          status: 'yes',
          isCheckable: true,
          value: { worstAllowedGermanGrade: 2.3, asWritten: '2.3 or better' },
          source: { quote: 'Final grade 2.3 or better' },
        },
        {
          type: 'gre',
          status: 'no',
          isCheckable: false,
          value: { strength: 'recommended' },
          source: { quote: 'GRE recommended.' },
        },
      ]);
    });

    it('falls back to the parser rows when DAAD changed the text', async () => {
      await sync(TEXT + ' New rule.');
      expect((await rows()).map((r) => [r.type, r.status])).toEqual([
        ['academic_background', 'yes'],
        ['gpa', 'unknown'],
      ]);
    });
  });
});
