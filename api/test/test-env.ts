// Runs before every e2e test file (jest `setupFiles`): points the app at the test database.
// Create it once with `npm run test:db:setup`.
import 'dotenv/config';
import { testDatabaseUrl } from './test-db';

process.env.DATABASE_URL = testDatabaseUrl(process.env.DATABASE_URL ?? '');
