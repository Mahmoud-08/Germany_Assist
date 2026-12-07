import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { ParsedProgram } from '../src/daad/daad.parser';
import { syncDaadProgram } from '../src/daad/daad.sync';
import { ProgramTopics } from '../src/daad/daad.topics';

// The DAAD sync on the real test database (GM-28d). Uses its own daadRefs (99000xx) and deletes
// them afterwards, so the other e2e files still see exactly the 5 seeded programs.
const REF_PLAIN = 9900001;
const REF_PROTECTED = 9900002;
const REFS = [String(REF_PLAIN), String(REF_PROTECTED)];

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
      },
    });
    const ids = programs.map((p) => p.id);
    await prisma.fee.deleteMany({ where: { programId: { in: ids } } });
    await prisma.program.deleteMany({ where: { id: { in: ids } } });
    await prisma.source.deleteMany({
      where: {
        id: {
          in: programs.flatMap((p) => [
            p.sourceId,
            ...p.fees.map((f) => f.sourceId),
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
});
