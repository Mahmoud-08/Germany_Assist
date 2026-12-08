// Shared set-up for the daad:* commands (GM-28d): the database, the DAAD client and the folders.
// DAAD_BASE_URL is optional and only for tests (a fake DAAD); the app itself never reads it.
import 'dotenv/config';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { createDaadClient } from '../src/daad/daad.fetch';
import { SyncContext } from '../src/daad/daad.run';

// app/api/scripts -> the repo root, where _inbox/ lives
const INBOX = join(__dirname, '..', '..', '..', '_inbox');

export function makeContext(): SyncContext {
  if (!process.env.DATABASE_URL)
    throw new Error('DATABASE_URL is not set (app/api/.env)');
  return {
    prisma: new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    }),
    client: createDaadClient({
      baseUrl: process.env.DAAD_BASE_URL || undefined,
    }),
    dir: join(INBOX, 'daad'),
    treeFile: join(INBOX, 'daad_eng_cs_filter_tree.json'),
    log: (message) => console.log(message),
  };
}

export const flag = (name: string) => process.argv.includes(name);
export function option(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at > -1 ? process.argv[at + 1] : undefined;
}

// Runs a command, always closes the database, and exits non-zero on an error, so a scheduler sees
// the failure.
export function runCommand(body: (ctx: SyncContext) => Promise<number | void>) {
  const ctx = makeContext();
  body(ctx)
    .then((code) => {
      process.exitCode = code ?? 0;
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(() => ctx.prisma.$disconnect());
}
