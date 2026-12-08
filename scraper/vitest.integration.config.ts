import { defineConfig } from 'vitest/config';

// Needs the Docker database running (DATABASE_URL in scraper/.env). Local only, like the api e2e tests.
export default defineConfig({
  test: {
    include: ['src/**/*.integration.spec.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
