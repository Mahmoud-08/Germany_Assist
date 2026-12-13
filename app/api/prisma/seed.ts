import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { deriveTopics } from '../src/programs/taxonomy';
import { loadContent } from '../src/content/content.loader';
import { syncContent } from '../src/content/content.sync';
import { programs } from './seed/programs';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// Delete children before parents, otherwise foreign keys (ON DELETE RESTRICT) stop us.
async function wipe() {
  await prisma.$transaction([
    prisma.progress.deleteMany(),
    prisma.shortlist.deleteMany(),
    prisma.report.deleteMany(),
    // Profiles that belong to an account are user data, not content: a re-seed keeps them (GM-42).
    // Their checklists still go, because the programs they point at are re-created below.
    prisma.userProfile.deleteMany({ where: { userId: null } }),
    prisma.programDocument.deleteMany(),
    prisma.documentStep.deleteMany(),
    prisma.stepDependency.deleteMany(),
    prisma.step.deleteMany(),
    prisma.document.deleteMany(),
    prisma.fee.deleteMany(),
    prisma.requirement.deleteMany(),
    prisma.deadline.deleteMany(),
    prisma.program.deleteMany(),
    prisma.university.deleteMany(),
    prisma.source.deleteMany(),
  ]);
}

// Trust rule: a check ("fully read") must say what was read, and when.
function assertCheckIsComplete(
  program: string,
  name: string,
  check?: { checkedAt: string; sources: string[] },
) {
  if (
    check &&
    (check.sources.length === 0 || Number.isNaN(Date.parse(check.checkedAt)))
  ) {
    throw new Error(
      `${program}: ${name} needs a valid checkedAt date and at least one source`,
    );
  }
}

async function main() {
  const fetchedAt = new Date();

  await wipe();

  for (const p of programs) {
    // One Source row per citation: same URL, different exact quote.
    const source = (quote: string, url: string = p.sourceUrl) => ({
      create: {
        url,
        quote,
        fetchedAt,
        contentHash: 'manual-entry',
      },
    });

    const university = await prisma.university.create({
      data: {
        name: p.university.name,
        city: p.university.city,
        website: p.university.website,
        type: p.university.type,
      },
    });

    const { quote, requirementsCheck, stepsCheck, ...programFields } =
      p.program;
    assertCheckIsComplete(p.program.name, 'requirementsCheck', requirementsCheck);
    assertCheckIsComplete(p.program.name, 'stepsCheck', stepsCheck);
    const topics = deriveTopics(programFields);
    if (topics.unmapped.length > 0) {
      console.warn(
        `Not placed in the topic tree (${p.program.name}):`,
        topics.unmapped,
      );
    }
    await prisma.program.create({
      data: {
        ...programFields,
        extra: programFields.extra as object,
        category: topics.category,
        specialties: topics.specialties,
        // verificationStatus stays at its default: unverified
        requirementsCheckedAt: requirementsCheck
          ? new Date(requirementsCheck.checkedAt)
          : null,
        requirementsSources: requirementsCheck?.sources ?? [],
        stepsCheckedAt: stepsCheck ? new Date(stepsCheck.checkedAt) : null,
        stepsSources: stepsCheck?.sources ?? [],
        university: { connect: { id: university.id } },
        source: source(quote),
        fees: {
          create: p.fees.map(({ quote, ...fee }) => ({
            ...fee,
            source: source(quote),
          })),
        },
        requirements: {
          create: p.requirements.map(({ quote, value, sourceUrl, ...req }) => ({
            ...req,
            value: value as object | undefined,
            source: source(quote, sourceUrl),
          })),
        },
        deadlines: {
          create: p.deadlines.map(({ quote, ...deadline }) => ({
            ...deadline,
            source: source(quote),
          })),
        },
      },
    });
  }

  console.log(`Seeded ${programs.length} program(s).`);

  // Egypt steps and documents live in app/api/content/*.yaml; `npm run import:content` does the same alone.
  const content = await syncContent(prisma, loadContent());
  console.log(
    `Imported ${content.steps} step(s) and ${content.documents} document(s).`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
