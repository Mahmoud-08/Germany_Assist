import { configDefaults, defineConfig } from 'vitest/config';

// Unit tests only: no database. The integration spec needs Postgres, so it has its own config.
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, '**/*.integration.spec.ts'],
  },
});
