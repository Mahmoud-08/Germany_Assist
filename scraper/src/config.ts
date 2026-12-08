import { z } from 'zod';

// Settings come from the environment and are checked once at startup, so a missing value stops
// the worker with a clear message instead of failing later inside a job (same idea as the api's
// env.validation.ts, written with zod because this is a plain Node process, not a Nest app).
const schema = z.object({
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, 'must be a postgresql:// connection string'),
  // GM-31. Optional here so fetching pages works without a key; the extraction refuses to start
  // without one (see requireApiKey). Never put it in a VITE_ variable or commit it.
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  // The model that reads the pages. A setting, so GM-32 can compare models without a code change.
  EXTRACT_MODEL: z.string().min(1).default('claude-opus-5-5'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: Record<string, string | undefined>): Config {
  // An empty line `ANTHROPIC_API_KEY=` in .env means "not set", not "a key that is empty".
  const cleaned = Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== ''),
  );
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment: ${problems}`);
  }
  return parsed.data;
}

export function requireApiKey(config: Config): string {
  if (!config.ANTHROPIC_API_KEY) {
    throw new Error(
      'ANTHROPIC_API_KEY is not set: create a key at console.anthropic.com and add it to scraper/.env',
    );
  }
  return config.ANTHROPIC_API_KEY;
}
