import 'dotenv/config';
import { loadConfig } from './config.js';
import pg from 'pg';
import { createClaudeClient } from './extract/claude.js';
import type { ExtractClient } from './extract/client.js';
import { createGeminiClient } from './extract/gemini.js';
import { createJobs } from './jobs/index.js';
import { createLogger } from './log.js';
import { createBoss, registerJobs } from './queue.js';

const log = createLogger();

async function main() {
  const config = loadConfig(process.env);
  const boss = createBoss(config.DATABASE_URL);
  // A second connection pool for our own tables (the pages). pg-boss keeps its own.
  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });

  // pg-boss reports its own problems (lost connection...) as "error" events. Without a listener
  // Node would treat them as unhandled and kill the process.
  boss.on('error', (error) => {
    log.error('pg-boss error', { error: error.message });
  });

  await boss.start();
  // The extraction runs only with the key of its provider (GM-66: free Gemini by default, or
  // Claude); fetching pages never needs one.
  const key =
    config.EXTRACT_PROVIDER === 'gemini'
      ? config.GEMINI_API_KEY
      : config.ANTHROPIC_API_KEY;
  let client: ExtractClient | undefined;
  if (key)
    client =
      config.EXTRACT_PROVIDER === 'gemini'
        ? createGeminiClient(key, { rpm: config.EXTRACT_RPM })
        : createClaudeClient(key);
  const extract = client ? { client, model: config.EXTRACT_MODEL } : undefined;
  if (extract)
    log.info('extraction on', {
      provider: config.EXTRACT_PROVIDER,
      model: config.EXTRACT_MODEL,
      rpm: config.EXTRACT_RPM,
    });
  else
    log.info(
      `extraction off: no ${config.EXTRACT_PROVIDER === 'gemini' ? 'GEMINI' : 'ANTHROPIC'}_API_KEY in scraper/.env`,
    );
  await registerJobs(boss, createJobs({ boss, pool, extract }), log);
  log.info('worker ready');

  // Ctrl+C or a stop signal: let a running job finish (up to 30 s), then close the connections.
  // A job cut off anyway is retried on the next start, because its row is still in the database.
  let stopping = false;
  const shutdown = (signal: string) => {
    if (stopping) return;
    stopping = true;
    log.info('worker stopping', { signal });
    boss
      .stop({ graceful: true, timeout: 30_000 })
      .then(() => pool.end())
      .then(() => {
        log.info('worker stopped');
        process.exit(0);
      })
      .catch((error: unknown) => {
        log.error('stop failed', { error: String(error) });
        process.exit(1);
      });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  log.error('worker could not start', {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
