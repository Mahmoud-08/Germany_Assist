// Creates (if missing), migrates and seeds the e2e test database (GM-28b).
//
//   npm run test:db:setup
//
// The test database is the dev database name plus "_test" (see test/test-db.ts). Seeding wipes
// every table first, so this script refuses to touch any database whose name does not end in
// "_test": your dev data cannot be reached from here.
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { Client } from 'pg';
import { databaseName, testDatabaseUrl } from '../test/test-db';

async function main() {
  const devUrl = process.env.DATABASE_URL;
  if (!devUrl) throw new Error('DATABASE_URL is not set (app/api/.env)');
  const testUrl = testDatabaseUrl(devUrl);
  const name = databaseName(testUrl);
  // Guard 1: only ever a test database. Guard 2: a plain name, so it is safe inside CREATE DATABASE.
  if (!/^[a-z0-9_]+_test$/.test(name)) {
    throw new Error(`Refusing to use "${name}": it must end in _test`);
  }

  // CREATE DATABASE cannot run inside the database it creates, so connect to the maintenance one.
  const admin = new URL(testUrl);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const exists = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [name],
    );
    if (exists.rowCount === 0) {
      await client.query(`CREATE DATABASE "${name}"`);
      console.log(`Created database ${name}.`);
    } else {
      console.log(`Database ${name} exists.`);
    }
  } finally {
    await client.end();
  }

  // The same commands as the dev database, aimed at the test one through DATABASE_URL (dotenv
  // never overrides a variable that is already set).
  const env = { ...process.env, DATABASE_URL: testUrl };
  for (const args of [
    ['prisma', 'migrate', 'deploy'],
    ['tsx', 'prisma/seed.ts'],
  ]) {
    const run = spawnSync(`npx ${args.join(' ')}`, {
      env,
      stdio: 'inherit',
      shell: true,
    });
    if (run.status !== 0) throw new Error(`"npx ${args.join(' ')}" failed`);
  }
  console.log(`Test database ${name} is ready. Run: npm run test:e2e`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
