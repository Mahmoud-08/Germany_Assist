// Writes one parsed DAAD program into the database (GM-28b). Like the content sync: a sync, not a
// wipe. The program is matched by `daadRef`, so a re-run keeps its id (saved shortlists point at
// it) and replaces only that program's own fees, requirements and deadlines.
//
// A PROTECTED program is never touched (GM-28d): a person put work into it, and the DAAD summary
// must not silently replace that work. The caller turns 'skipped_protected' into a pending change.
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { ParsedProgram } from './daad.parser';
import { applyReading, Reading } from './daad.reading';
import { ProgramTopics } from './daad.topics';
import { institutionKind } from '../programs/institution-kind';

export interface DaadProgramInput {
  id: number;
  // The saved page: where it came from, when, and its fingerprint (from the pull's manifest).
  url: string;
  fetchedAt: Date;
  contentHash: string;
  parsed: ParsedProgram;
  topics: ProgramTopics;
  // GM-28e: the reading of this program's admission text, if there is one. Applied here, on every
  // sync, so a page change never loses it. A stale or broken reading is ignored (the parser's own
  // rows are stored); the callers report it.
  reading?: Reading;
}

export type SyncOutcome = 'created' | 'updated' | 'skipped_protected';

const MANUAL = 'manual-entry';

// The fields that decide whether a program is protected. Select these, then ask protectedBecause.
export const PROTECTION_SELECT = {
  verificationStatus: true,
  requirementsCheckedAt: true,
  stepsCheckedAt: true,
  source: { select: { contentHash: true } },
} as const;

export interface ProtectionFields {
  verificationStatus: string;
  requirementsCheckedAt: Date | null;
  stepsCheckedAt: Date | null;
  source: { contentHash: string };
}

// Why a program must not be changed by the DAAD sync, one reason per rule that applies. An empty
// list means "not protected". Reasons, not a yes or no, so a pending change can say why it waits.
export function protectedBecause(program: ProtectionFields): string[] {
  const reasons: string[] = [];
  if (program.source.contentHash === MANUAL) reasons.push('entered by hand');
  if (program.verificationStatus === 'verified') reasons.push('verified');
  if (program.requirementsCheckedAt) reasons.push('requirements checked');
  if (program.stepsCheckedAt) reasons.push('steps checked');
  return reasons;
}

// Universities are looked up by name and city. The same name in two cities is two rows, which
// keeps the city on each program card right. `cache` saves a query per program.
// The homepage (GM-65) is stored on create, and filled in on a university that has none yet. A
// website that is already there is kept: the hand-entered ones, and the first value a sync saw.
// (On DAAD, every program of a university gives the same homepage.)
async function universityId(
  tx: Prisma.TransactionClient,
  input: DaadProgramInput,
  cache: Map<string, string>,
): Promise<string> {
  const {
    universityName: name,
    universityCity: city,
    universityWebsite: website,
  } = input.parsed;
  const key = `${name}|${city ?? ''}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const existing = await tx.university.findFirst({
    where: { name, city },
    select: { id: true, website: true, type: true, kind: true },
  });
  if (existing) {
    // GM-69: the group follows from the stored DAAD type and the name, so it is set again here
    // when a rule changed since the row was made.
    const kind = institutionKind(existing.type, name);
    const fillWebsite = !existing.website && website;
    if (fillWebsite || kind !== existing.kind)
      await tx.university.update({
        where: { id: existing.id },
        data: { ...(fillWebsite && { website }), kind },
      });
  }
  const type = input.topics.universityType;
  const id =
    existing?.id ??
    (
      await tx.university.create({
        data: { name, city, website, type, kind: institutionKind(type, name) },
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
  const { topics } = input;
  const { parsed } = applyReading(input.parsed, input.reading);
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
        ...PROTECTION_SELECT,
        fees: { select: { sourceId: true } },
        requirements: { select: { sourceId: true } },
        deadlines: { select: { sourceId: true } },
      },
    });
    // Checked inside the transaction, so a program marked checked a moment ago is still safe.
    if (existing && protectedBecause(existing).length > 0) {
      return 'skipped_protected';
    }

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
