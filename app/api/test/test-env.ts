// Runs before every e2e test file (jest `setupFiles`): points the app at the test database.
// Create it once with `npm run test:db:setup`.
import 'dotenv/config';
import { testDatabaseUrl } from './test-db';

process.env.DATABASE_URL = testDatabaseUrl(process.env.DATABASE_URL ?? '');

// GM-57. The rate limits are per username and per IP, and every e2e request comes from the same IP.
// Out of the way here; test/rate-limit.e2e-spec.ts sets small ones before it builds its own app.
for (const key of [
  'RATE_LIMIT_LOGIN_USER',
  'RATE_LIMIT_LOGIN_IP',
  'RATE_LIMIT_REGISTER_IP',
  'RATE_LIMIT_RESET',
  'RATE_LIMIT_SENSITIVE',
]) {
  process.env[key] ??= '100000';
}
