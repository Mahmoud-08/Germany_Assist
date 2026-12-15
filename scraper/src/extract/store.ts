import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { websiteOf } from '../pages/overrides.js';
import { EXCLUDED_MODELS } from './client.js';
import { pageUrl } from '../pages/store.js';
import type { Topic } from './schema.js';
import type { PageCandidate, SkippedPage } from './select-pages.js';
import type { ProgramInfo } from './prompt.js';

// All SQL for the extraction tables (GM-31). Same rules as pages/store.ts: the api owns the
// schema and the migrations, the worker writes plain SQL, the database writes UTC timestamps.
const NOW_UTC = "(now() at time zone 'utc')";

export interface ProgramInput {
  program: ProgramInfo;
  // False when no page row exists for the program website (not stored, or a dead address).
  hasWebsite: boolean;
  candidates: PageCandidate[];
}

export interface FactToSave {
  topic: Topic;
  status: 'yes' | 'no' | 'unknown';
  value: Record<string, unknown> | null;
  quote: string;
  pageVersionId: string;
  pdfPage: number | null;
  note: string | null;
}

export interface ExtractionToSave {
  programId: string;
  status: 'succeeded' | 'failed';
  inputHash: string;
  promptVersion: number;
  model: string;
  pageVersionIds: string[];
  pagesSkipped: SkippedPage[];
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  costUsd: number;
  attempts: number;
  error: string | null;
  factsDropped: Record<string, number>;
  facts: FactToSave[];
}

export interface ExtractReport {
  runs: { status: string; n: number }[];
  errors: { error: string; n: number }[];
  facts: { topic: string; status: string; n: number }[];
  dropped: Record<string, number>;
  tokens: { input: number; output: number; cacheRead: number };
  costUsd: number;
  programsWithoutRun: number;
  programsWithoutWebsite: {
    id: string;
    name: string;
    officialUrl: string | null;
  }[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createExtractStore(pool: pg.Pool) {
  return {
    // A program by its id, or by its DAAD number (easier to type: OTH's AI program is 8977).
    async resolveProgram(idOrDaadRef: string): Promise<string | null> {
      const { rows } = await pool.query<{ id: string }>(
        UUID.test(idOrDaadRef)
          ? 'select id from program where id = $1'
          : 'select id from program where daad_ref = $1',
        [idOrDaadRef],
      );
      return rows[0]?.id ?? null;
    },

    // Programs in a fixed order (by name), for `--limit N` and `--all`.
    async programIds(limit?: number): Promise<string[]> {
      const { rows } = await pool.query<{ id: string }>(
        `select id from program order by name, id${limit ? ' limit $1' : ''}`,
        limit ? [limit] : [],
      );
      return rows.map((r) => r.id);
    },

    // GM-66: programs that already have a succeeded run with this prompt version, whichever model
    // wrote it. The batch run skips them, so it can stop at the daily limit and continue later
    // without reading a program twice. (The input hash includes the model, so it can't do this.)
    async doneProgramIds(promptVersion: number): Promise<Set<string>> {
      const { rows } = await pool.query<{ program_id: string }>(
        `select distinct program_id from extraction
         where status = 'succeeded' and prompt_version = $1 and not (model = any($2::text[]))`,
        [promptVersion, [...EXCLUDED_MODELS]],
      );
      return new Set(rows.map((r) => r.program_id));
    },

    // The program and every stored page within two links of its website, each with the text of
    // its latest version. A page reached two ways keeps the shorter way and the better score.
    async programInput(programId: string): Promise<ProgramInput | null> {
      const programs = await pool.query<
        ProgramInfo & { daadRef: string | null }
      >(
        `select pr.id, pr.name, u.name as university, pr.daad_ref as "daadRef", pr.official_url as "officialUrl"
         from program pr join university u on u.id = pr.university_id
         where pr.id = $1`,
        [programId],
      );
      const row = programs.rows[0];
      if (!row) return null;
      // GM-68: an override replaces a dead DAAD address (data/website-overrides.json).
      const { daadRef, ...rest } = row;
      const program: ProgramInfo = {
        ...rest,
        officialUrl: websiteOf(daadRef, rest.officialUrl),
      };
      // The page rows hold normalized addresses (see pageUrl), DAAD's address may not be.
      const rootUrl = program.officialUrl ? pageUrl(program.officialUrl) : null;
      const roots = rootUrl
        ? await pool.query<{ id: string }>(
            'select id from page where url = $1',
            [rootUrl],
          )
        : { rows: [] };
      const rootId = roots.rows[0]?.id;
      if (!rootId) return { program, hasWebsite: false, candidates: [] };

      const { rows } = await pool.query<{
        page_id: string;
        version_id: string;
        url: string;
        level: number;
        score: number;
        content_type: string;
        text: string;
      }>(
        `with reach as (
           select $1::uuid as page_id, 0 as level, 0 as score
           union all
           select l1.to_page_id, 1, l1.score from page_link l1 where l1.from_page_id = $1
           union all
           select l2.to_page_id, 2, l2.score
           from page_link l1 join page_link l2 on l2.from_page_id = l1.to_page_id
           where l1.from_page_id = $1
         ),
         best as (
           select page_id, min(level) as level, max(score) as score from reach group by page_id
         )
         select p.id as page_id, v.id as version_id, p.url, b.level, b.score, v.content_type, v.text
         from best b
         join page p on p.id = b.page_id
         join lateral (
           select id, content_type, text from page_version
           where page_id = p.id order by last_seen_at desc limit 1
         ) v on true`,
        [rootId],
      );
      return {
        program,
        hasWebsite: true,
        candidates: rows.map((r) => ({
          pageId: r.page_id,
          versionId: r.version_id,
          url: r.url,
          level: r.level,
          score: r.score,
          isPdf: r.content_type === 'application/pdf',
          text: r.text,
        })),
      };
    },

    async hasSucceeded(programId: string, inputHash: string): Promise<boolean> {
      const { rows } = await pool.query(
        `select 1 from extraction where program_id = $1 and input_hash = $2 and status = 'succeeded'`,
        [programId, inputHash],
      );
      return rows.length > 0;
    },

    // One transaction: the run and all its facts, or nothing. A run with the same input replaces
    // the earlier one (a retry of a failed run, or a deliberate --force), facts included.
    async saveExtraction(e: ExtractionToSave): Promise<string> {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const { rows } = await client.query<{ id: string }>(
          `insert into extraction
             (id, program_id, status, input_hash, prompt_version, model, page_version_ids, pages_skipped,
              input_tokens, output_tokens, cache_read_tokens, cost_usd, attempts, error, facts_dropped,
              created_at, finished_at)
           values ($1, $2, $3::"ExtractionStatus", $4, $5, $6, $7::uuid[], $8::jsonb,
                   $9, $10, $11, $12, $13, $14, $15::jsonb, ${NOW_UTC}, ${NOW_UTC})
           on conflict (program_id, input_hash) do update set
             status = excluded.status, prompt_version = excluded.prompt_version, model = excluded.model,
             page_version_ids = excluded.page_version_ids, pages_skipped = excluded.pages_skipped,
             input_tokens = excluded.input_tokens, output_tokens = excluded.output_tokens,
             cache_read_tokens = excluded.cache_read_tokens, cost_usd = excluded.cost_usd,
             attempts = excluded.attempts, error = excluded.error,
             facts_dropped = excluded.facts_dropped, finished_at = excluded.finished_at
           returning id`,
          [
            randomUUID(),
            e.programId,
            e.status,
            e.inputHash,
            e.promptVersion,
            e.model,
            e.pageVersionIds,
            JSON.stringify(e.pagesSkipped),
            e.inputTokens,
            e.outputTokens,
            e.cacheReadTokens,
            e.costUsd.toFixed(4),
            e.attempts,
            e.error,
            JSON.stringify(e.factsDropped),
          ],
        );
        const extractionId = rows[0].id;
        await client.query(
          'delete from extracted_fact where extraction_id = $1',
          [extractionId],
        );
        for (const f of e.facts) {
          await client.query(
            `insert into extracted_fact
               (id, extraction_id, program_id, topic, status, value, quote, page_version_id, pdf_page, note)
             values ($1, $2, $3, $4::"ExtractedTopic", $5::"YesNoUnknown", $6::jsonb, $7, $8, $9, $10)`,
            [
              randomUUID(),
              extractionId,
              e.programId,
              f.topic,
              f.status,
              f.value === null ? null : JSON.stringify(f.value),
              f.quote,
              f.pageVersionId,
              f.pdfPage,
              f.note,
            ],
          );
        }
        await client.query('commit');
        return extractionId;
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },

    async report(): Promise<ExtractReport> {
      const runs = await pool.query<{ status: string; n: string }>(
        'select status::text, count(*) as n from extraction group by status order by status',
      );
      const errors = await pool.query<{ error: string; n: string }>(
        `select error, count(*) as n from extraction where status = 'failed'
         group by error order by count(*) desc, error`,
      );
      const facts = await pool.query<{
        topic: string;
        status: string;
        n: string;
      }>(
        `select f.topic::text, f.status::text, count(*) as n
         from extracted_fact f join extraction e on e.id = f.extraction_id
         where e.status = 'succeeded'
         group by f.topic, f.status order by f.topic, f.status`,
      );
      const dropped = await pool.query<{ reason: string; n: string }>(
        `select key as reason, sum(value::int) as n
         from extraction, jsonb_each_text(facts_dropped) group by key order by key`,
      );
      const totals = await pool.query<{
        i: string;
        o: string;
        c: string;
        usd: string;
      }>(
        `select coalesce(sum(input_tokens), 0) as i, coalesce(sum(output_tokens), 0) as o,
                coalesce(sum(cache_read_tokens), 0) as c, coalesce(sum(cost_usd), 0) as usd
         from extraction`,
      );
      const withoutRun = await pool.query<{ n: string }>(
        'select count(*) as n from program pr where not exists (select 1 from extraction e where e.program_id = pr.id)',
      );
      const programs = await pool.query<{
        id: string;
        name: string;
        daad_ref: string | null;
        official_url: string | null;
      }>('select id, name, daad_ref, official_url from program order by name');
      const known = new Set(
        (
          await pool.query<{ url: string }>(
            'select url from page where depth = 0',
          )
        ).rows.map((r) => r.url),
      );
      const withoutWebsite = {
        rows: programs.rows.filter((p) => {
          const site = websiteOf(p.daad_ref, p.official_url);
          const url = site ? pageUrl(site) : null;
          return !url || !known.has(url);
        }),
      };
      const t = totals.rows[0];
      return {
        runs: runs.rows.map((r) => ({ status: r.status, n: Number(r.n) })),
        errors: errors.rows.map((r) => ({ error: r.error, n: Number(r.n) })),
        facts: facts.rows.map((r) => ({
          topic: r.topic,
          status: r.status,
          n: Number(r.n),
        })),
        dropped: Object.fromEntries(
          dropped.rows.map((r) => [r.reason, Number(r.n)]),
        ),
        tokens: {
          input: Number(t.i),
          output: Number(t.o),
          cacheRead: Number(t.c),
        },
        costUsd: Number(t.usd),
        programsWithoutRun: Number(withoutRun.rows[0].n),
        programsWithoutWebsite: withoutWebsite.rows.map((r) => ({
          id: r.id,
          name: r.name,
          officialUrl: r.official_url,
        })),
      };
    },
  };
}

export type ExtractStore = ReturnType<typeof createExtractStore>;
