// Writes one parsed DAAD program into the database (GM-28b). Like the content sync: a sync, not a
// wipe. The program is matched by `daadRef`, so a re-run keeps its id (saved shortlists point at
// it) and replaces only that program's own fees, requirements and deadlines.
//
// A program that was entered by hand (its source has contentHash 'manual-entry') is never touched:
// its facts were researched from more pages than the DAAD summary.
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { ParsedProgram } from './daad.parser';
import { ProgramTopics } from './daad.topics';

export interface DaadProgramInput {
  id: number;
  // The saved page: where it came from, when, and its fingerprint (from the pull's manifest).
  url: string;
  fetchedAt: Date;
  contentHash: string;
  parsed: ParsedProgram;
  topics: ProgramTopics;
}

export type SyncOutcome = 'created' | 'updated' | 'skipped_manual';

const MANUAL = 'manual-entry';

// Universities are looked up by name and city. The same name in two cities is two rows, which
// keeps the city on each program card right. `cache` saves a query per program.
async function universityId(
  tx: Prisma.TransactionClient,
  input: DaadProgramInput,
  cache: Map<string, string>,
): Promise<string> {
  const { universityName: name, universityCity: city } = input.parsed;
  const key = `${name}|${city ?? ''}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const existing = await tx.university.findFirst({
    where: { name, city },
    select: { id: true },
  });
  const id =
    existing?.id ??
    (
      await tx.university.create({
        data: { name, city, type: input.topics.universityType },
        select: { id: true },
      })
    ).id;
  cache.set(key, id);
  return id;
}

export async function syncDaadProgram(
  prisma: PrismaClient,
  input: DaadProgramInput,
  universityCache: Map<string, string> = new Map(),
): Promise<SyncOutcome> {
  const { parsed, topics } = input;
  const daadRef = String(input.id);
  const programQuote = parsed.quote;
  if (programQuote === null) {
    // The caller checks this first; a program without a source quote is never stored.
    throw new Error(`DAAD ${daadRef}: no source quote for the program`);
  }

  // One Source row per citation: same page, different exact quote.
  const source = (quote: string) => ({
    create: {
      url: input.url,
      quote,
      fetchedAt: input.fetchedAt,
      contentHash: input.contentHash,
    },
  });

  return prisma.$transaction(async (tx) => {
    const existing = await tx.program.findUnique({
      where: { daadRef },
      select: {
        id: true,
        source: { select: { contentHash: true } },
        fees: { select: { sourceId: true } },
        requirements: { select: { sourceId: true } },
        deadlines: { select: { sourceId: true } },
      },
    });
    if (existing?.source.contentHash === MANUAL) return 'skipped_manual';

    const fields = {
      edition: parsed.edition,
      name: parsed.name,
      degreeType: parsed.degreeType,
      subjectGroup: topics.subjectGroup,
      areaOfStudy: topics.areaOfStudy,
      subjects: topics.subjects,
      category: topics.category,
      specialties: topics.specialties,
      teachingLanguages: parsed.teachingLanguages,
      studyModes: parsed.studyModes,
      startTerms: parsed.startTerms,
      durationSemesters: parsed.durationSemesters,
      officialUrl: parsed.officialUrl,
      extra: parsed.extra as Prisma.InputJsonObject,
    };

    const facts = {
      fees: {
        create: parsed.fees.map(({ quote, ...fee }) => ({
          ...fee,
          source: source(quote),
        })),
      },
      requirements: {
        create: parsed.requirements.map(({ quote, value, ...req }) => ({
          ...req,
          value: value as Prisma.InputJsonObject | undefined,
          source: source(quote),
        })),
      },
      deadlines: {
        create: parsed.deadlines.map(({ quote, ...deadline }) => ({
          ...deadline,
          source: source(quote),
        })),
      },
    };

    const universityRef = {
      connect: { id: await universityId(tx, input, universityCache) },
    };

    if (!existing) {
      await tx.program.create({
        data: {
          daadRef,
          ...fields,
          // verificationStatus stays at its default: unverified
          university: universityRef,
          source: source(programQuote),
          ...facts,
        },
      });
      return 'created';
    }

    // Replace this program's own facts. The old sources go with them, so nothing is left behind.
    const oldSourceIds = [
      ...existing.fees,
      ...existing.requirements,
      ...existing.deadlines,
    ].map((f) => f.sourceId);
    await tx.fee.deleteMany({ where: { programId: existing.id } });
    await tx.requirement.deleteMany({ where: { programId: existing.id } });
    await tx.deadline.deleteMany({ where: { programId: existing.id } });
    await tx.source.deleteMany({ where: { id: { in: oldSourceIds } } });
    await tx.program.update({
      where: { id: existing.id },
      data: {
        ...fields,
        university: universityRef,
        // The program's own source row is updated in place, so its id stays.
        source: {
          update: {
            url: input.url,
            quote: programQuote,
            fetchedAt: input.fetchedAt,
            contentHash: input.contentHash,
          },
        },
        ...facts,
      },
    });
    return 'updated';
  });
}
