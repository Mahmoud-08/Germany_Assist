import { z } from 'zod';
import { EXCLUDED_MODELS } from './extract/client.js';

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
    // GM-68: a second Gemini free-tier account doubles the daily quota (120 requests/day).
    // Same models, separate key — each key has its own independent quota.
    GEMINI_API_KEY2: z.string().min(1).optional(),
    // A third free account (another person's), for more lanes at once.
    GEMINI_API_KEY3: z.string().min(1).optional(),
    GEMINI_API_KEY4: z.string().min(1).optional(),
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    // GM-68: Groq's free tier as extra lanes in the batch run (models named "groq/..." in
    // EXTRACT_MODELS). Only needed when such a lane is listed.
    GROQ_API_KEY: z.string().min(1).optional(),
    // The model that reads the pages. Left out: the provider's default (below).
    EXTRACT_MODEL: z.string().min(1).optional(),
    // GM-66: requests per minute we allow ourselves. The free-tier limits are per account (Google
    // doesn't publish them): set it from https://aistudio.google.com/rate-limit. Low by default.
    EXTRACT_RPM: z.coerce.number().int().min(1).max(1000).default(5),
    // GM-66: the batch run (`npm run extract:run`) uses several free models at once, each with its
    // own daily quota. An ordered list of `model:requests-per-minute`, e.g.
    // "gemini-4-hydrogen:5,gemini-3.5-flash-lite:15". Only these models are ever used.
    EXTRACT_MODELS: z.string().min(1).optional(),
  })
  .transform((env, ctx) => {
    const model =
      env.EXTRACT_MODEL ??
      (env.EXTRACT_PROVIDER === 'gemini'
        ? 'gemini-4-hydrogen'
        : 'claude-opus-5-5');
    const models = env.EXTRACT_MODELS
      ? parseModelList(env.EXTRACT_MODELS)
      : [{ model, rpm: env.EXTRACT_RPM }];
    if (models === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['EXTRACT_MODELS'],
        message:
          'must be a comma-separated list of model:requests-per-minute, e.g. gemini-4-hydrogen:5',
      });
      return z.NEVER;
    }
    return { ...env, EXTRACT_MODEL: model, EXTRACT_MODELS: models };
  })
  // A Claude model name sent to Google (or the other way round) would only fail later, in a job.
  .superRefine((env, ctx) => {
    const prefix = env.EXTRACT_PROVIDER === 'gemini' ? 'gemini-' : 'claude-';
    if (!env.EXTRACT_MODEL.startsWith(prefix))
      ctx.addIssue({
        code: 'custom',
        path: ['EXTRACT_MODEL'],
        message:
          'must be a model of EXTRACT_PROVIDER (gemini-... or claude-...)',
      });
    // A "groq/..." lane is its own provider (GM-68), allowed next to the Gemini lanes.
    if (
      env.EXTRACT_MODELS.some(
        (m) => !m.model.startsWith(prefix) && !m.model.startsWith('groq/'),
      )
    )
      ctx.addIssue({
        code: 'custom',
        path: ['EXTRACT_MODELS'],
        message: 'every model must be a model of EXTRACT_PROVIDER, or groq/...',
      });
    // GM-68: a model whose answers are not good enough is refused at startup.
    const excluded = [
      env.EXTRACT_MODEL,
      ...env.EXTRACT_MODELS.map((m) => m.model),
    ].filter((m) => (EXCLUDED_MODELS as readonly string[]).includes(m));
    if (excluded.length > 0)
      ctx.addIssue({
        code: 'custom',
        path: ['EXTRACT_MODELS'],
        message: `${excluded.join(', ')} is excluded: its answers miss too much (GM-68 pilot)`,
      });
    if (
      env.EXTRACT_MODELS.some((m) => m.model.startsWith('groq/')) &&
      !env.GROQ_API_KEY
    )
      ctx.addIssue({
        code: 'custom',
        path: ['GROQ_API_KEY'],
        message:
          'a groq/... model is listed in EXTRACT_MODELS: add GROQ_API_KEY to scraper/.env (free key at console.groq.com/keys)',
      });
  });

export interface ModelLimit {
  model: string;
  rpm: number;
}

// "a:5, b:15" -> [{ model: 'a', rpm: 5 }, { model: 'b', rpm: 15 }]. Null when any part is not
// `model:number`, or a model appears twice (two lanes would share one quota).
export function parseModelList(raw: string): ModelLimit[] | null {
  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const list: ModelLimit[] = [];
  for (const part of parts) {
    const m = part.match(/^([a-z0-9./-]+):(\d+)$/i);
    if (!m || Number(m[2]) < 1) return null;
    if (list.some((l) => l.model === m[1])) return null;
    list.push({ model: m[1], rpm: Number(m[2]) });
  }
  return list.length > 0 ? list : null;
}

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
