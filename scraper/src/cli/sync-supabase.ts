// GM-68: syncs the extracted program data to a Supabase PostgreSQL database so the owner can
// share it without exposing the local machine. Creates (or replaces) one row per program with:
//   - university name, program name, subject / major
//   - program URL and university root URL
//   - one column per document kind: 1 = needed, 0 = not needed, null = not stated yet
//   - admissions email
//   - which page the data came from and when
//
// Run after every extraction batch:
//   npm run sync:supabase
//
// The Supabase connection string goes in scraper/.env as SUPABASE_URL.
// Raw page bytes (raw_gzip) are NOT copied: only the structured facts.
import '../env.js';
import pg from 'pg';
import { loadConfig } from '../config.js';

const DOCUMENT_KINDS = [
  'degree_certificate',
  'transcript',
  'english_proof',
  'german_proof',
  'aps',
  'uni_assist_vpd',
  'gre_gmat',
  'cv',
  'motivation_letter',
  'recommendation',
  'module_descriptions',
  'ects_rules',
  'work_experience',
  'aptitude_test_interview',
  'application_fee',
  'certified_copies_translations',
  'passport',
] as const;

// Readable column names in the Supabase table.
const COL: Record<string, string> = {
  degree_certificate: 'degree_certificate',
  transcript: 'transcript',
  english_proof: 'english_proof',
  german_proof: 'german_proof',
  aps: 'aps',
  uni_assist_vpd: 'vpd',
  gre_gmat: 'gre_gmat',
  cv: 'cv',
  motivation_letter: 'motivation_letter',
  recommendation: 'recommendation',
  module_descriptions: 'module_descriptions',
  ects_rules: 'ects_rules',
  work_experience: 'work_experience',
  aptitude_test_interview: 'aptitude_test',
  application_fee: 'application_fee',
  certified_copies_translations: 'certified_copies',
  passport: 'passport',
};

interface ProgramRow {
  id: string;
  program_name: string;
  university: string;
  major: string | null;
  program_url: string | null;
  university_url: string | null;
  extraction_id: string | null;
  data_source: string | null;
  last_updated: Date | null;
}

interface FactRow {
  topic: string;
  status: string;
  optional: boolean | null;
  kind: string | null;
  email: string | null;
}

async function main() {
  const config = loadConfig(process.env);
  if (!process.env.SUPABASE_URL)
    throw new Error(
      'SUPABASE_URL is not set in scraper/.env — add the Supabase transaction-pooler connection string',
    );

  const local = new pg.Pool({ connectionString: config.DATABASE_URL });
  const remote = new pg.Pool({
    connectionString: process.env.SUPABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    // Create the table if it doesn't exist yet.
    const docCols = DOCUMENT_KINDS.map((k) => `  ${COL[k]} smallint`).join(
      ',\n',
    );
    await remote.query(`
      create table if not exists programs (
        id            text primary key,
        program_name  text not null,
        university    text not null,
        major         text,
        program_url   text,
        university_url text,
${docCols},
        admissions_email text,
        data_source   text,
        last_updated  date
      )
    `);
    // Supabase serves tables in "public" through its web API. Row-level security with no policy
    // means that API returns nothing: only the dashboard and this connection see the rows.
    await remote.query('alter table programs enable row level security');

    // Read all programs with their latest good extraction.
    const { rows: programs } = await local.query<ProgramRow>(`
      select
        p.id,
        p.name                                              as program_name,
        u.name                                              as university,
        coalesce(nullif(array_to_string(p.subjects, ' / '), ''), p.subject_group) as major,
        p.official_url                                      as program_url,
        coalesce(u.website, substring(p.official_url from '^https?://[^/]+')) as university_url,
        e.id                                               as extraction_id,
        pv.url                                             as data_source,
        e.created_at::date                                 as last_updated
      from program p
      join university u on u.id = p.university_id
      left join lateral (
        select e2.id, e2.created_at
        from extraction e2
        where e2.program_id = p.id
          and e2.status = 'succeeded'
          and e2.prompt_version >= 3
          and e2.model <> 'gemini-3.5-flash-lite'
        order by e2.created_at desc
        limit 1
      ) e on true
      left join lateral (
        select pg2.url
        from extracted_fact f2
        join page_version pv2 on pv2.id = f2.page_version_id
        join page pg2 on pg2.id = pv2.page_id
        where f2.extraction_id = e.id
        order by (f2.topic = 'document') desc
        limit 1
      ) pv on true
      order by u.name, p.name
    `);

    // For each program with an extraction, read its document and contact facts.
    let upserted = 0;
    let noData = 0;
    for (const prog of programs) {
      if (!prog.extraction_id) {
        // No extraction yet: upsert with nulls so it appears in the table.
        await remote.query(
          `insert into programs (id, program_name, university, major, program_url, university_url)
           values ($1,$2,$3,$4,$5,$6)
           on conflict (id) do update set
             program_name=excluded.program_name,
             university=excluded.university,
             major=excluded.major,
             program_url=excluded.program_url,
             university_url=excluded.university_url`,
          [
            prog.id,
            prog.program_name,
            prog.university,
            prog.major,
            prog.program_url,
            prog.university_url,
          ],
        );
        noData++;
        continue;
      }

      // Document facts: 1 = required or optional, 0 = not required, null = not stated.
      const { rows: facts } = await local.query<FactRow>(
        `select f.topic::text, f.status::text, (f.value->>'optional')::boolean as optional,
                f.value->>'kind' as kind, f.value->>'email' as email
         from extracted_fact f
         where f.extraction_id = $1
           and f.topic in ('document','admissions_contact')`,
        [prog.extraction_id],
      );

      const docValues: Record<string, number | null> = {};
      for (const kind of DOCUMENT_KINDS) docValues[COL[kind]] = null;

      let email: string | null = null;
      for (const f of facts) {
        if (f.topic === 'admissions_contact' && f.email) {
          email = f.email;
        }
        if (f.topic === 'document' && f.kind && f.kind in COL) {
          const col = COL[f.kind];
          const val = f.status === 'yes' ? 1 : f.status === 'no' ? 0 : null;
          // If we already have a 1, keep it.
          if (docValues[col] !== 1) docValues[col] = val;
        }
      }

      const cols = [
        'id',
        'program_name',
        'university',
        'major',
        'program_url',
        'university_url',
        ...DOCUMENT_KINDS.map((k) => COL[k]),
        'admissions_email',
        'data_source',
        'last_updated',
      ];
      const vals = [
        prog.id,
        prog.program_name,
        prog.university,
        prog.major,
        prog.program_url,
        prog.university_url,
        ...DOCUMENT_KINDS.map((k) => docValues[COL[k]] ?? null),
        email,
        prog.data_source,
        prog.last_updated,
      ];
      const placeholders = vals.map((_, i) => `$${i + 1}`).join(',');
      const updates = cols
        .filter((c) => c !== 'id')
        .map((c) => `${c}=excluded.${c}`)
        .join(',');
      await remote.query(
        `insert into programs (${cols.join(',')}) values (${placeholders})
         on conflict (id) do update set ${updates}`,
        vals,
      );
      upserted++;
    }

    console.log(
      `synced ${upserted} programs with data, ${noData} without data yet — total ${programs.length}`,
    );
    console.log(
      `view at: https://supabase.com/dashboard/project/ppibvfdfvajwnvizfdxd/editor`,
    );
  } finally {
    await local.end();
    await remote.end();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
