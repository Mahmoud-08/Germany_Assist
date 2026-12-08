import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { loadContent } from '../src/content/content.loader';
import { syncContent } from '../src/content/content.sync';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// Validate first: if a file is wrong we stop before touching the database.
syncContent(prisma, loadContent())
  .then((r) =>
    console.log(
      `Content synced: ${r.steps} step(s), ${r.documents} document(s); removed ${r.removedSteps} step(s), ${r.removedDocuments} document(s).`,
    ),
  )
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
