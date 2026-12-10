import { z } from 'zod';

// Settings come from the environment and are checked once at startup, so a missing value stops
// the worker with a clear message instead of failing later inside a job (same idea as the api's
// env.validation.ts, written with zod because this is a plain Node process, not a Nest app).
const schema = z
  .object({
    DATABASE_URL: z
      .string()
      .regex(
        /^postgres(ql)?:\/\//,
        'must be a postgresql:// connection string',
      ),
    // GM-66: who reads the pages. Gemini's free tier is the default (owner's key, no billing,
    // ever); Claude (GM-31, paid) stays as an option.
    EXTRACT_PROVIDER: z.enum(['gemini', 'claude']).default('gemini'),
    // Keys are optional here so fetching pages works without one; the extraction refuses to
    // start without the key of its provider (see requireApiKey). Never put them in a VITE_
    // variable or commit them.
    GEMINI_API_KEY: z.string().min(1).optional(),
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    // The model that reads the pages. Left out: the provider's default (below).
    EXTRACT_MODEL: z.string().min(1).optional(),
    // GM-66: requests per minute we allow ourselves. The free-tier limits are per account (Google
    // doesn't publish them): set it from https://aistudio.google.com/rate-limit. Low by default.
    EXTRACT_RPM: z.coerce.number().int().min(1).max(1000).default(5),
  })
  .transform((env) => ({
    ...env,
    EXTRACT_MODEL:
      env.EXTRACT_MODEL ??
      (env.EXTRACT_PROVIDER === 'gemini'
        ? 'gemini-4-hydrogen'
        : 'claude-opus-5-5'),
  }))
  // A Claude model name sent to Google (or the other way round) would only fail later, in a job.
  .refine(
    (env) =>
      env.EXTRACT_MODEL.startsWith(
        env.EXTRACT_PROVIDER === 'gemini' ? 'gemini-' : 'claude-',
      ),
    {
      path: ['EXTRACT_MODEL'],
      message: 'must be a model of EXTRACT_PROVIDER (gemini-... or claude-...)',
    },
  );

export type Config = z.infer<typeof schema>;

export function loadConfig(env: Record<string, string | undefined>): Config {
  // An empty line `GEMINI_API_KEY=` in .env means "not set", not "a key that is empty".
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

// The key of the chosen provider, or a message saying where to get it.
export function requireApiKey(config: Config): string {
  if (config.EXTRACT_PROVIDER === 'gemini') {
    if (!config.GEMINI_API_KEY)
      throw new Error(
        'GEMINI_API_KEY is not set: create a free key at https://aistudio.google.com/apikey (no billing) and add it to scraper/.env',
      );
    return config.GEMINI_API_KEY;
  }
  if (!config.ANTHROPIC_API_KEY)
    throw new Error(
      'ANTHROPIC_API_KEY is not set: create a key at console.anthropic.com and add it to scraper/.env',
    );
  return config.ANTHROPIC_API_KEY;
}
