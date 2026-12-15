import { z } from 'zod';
import { addUsage, costUsd, NO_USAGE, type Usage } from './client.js';
import { inputHash, PROMPT_VERSION, SYSTEM_PROMPT } from './prompt.js';
import {
  checkFacts,
  MAX_ATTEMPTS,
  prepareProgram,
  type RunDeps,
  type RunOutcome,
} from './run.js';
import { AnswerSchema, type Answer } from './schema.js';
import type { ChosenPage, PageSelection } from './select-pages.js';
import type { ProgramInfo } from './prompt.js';

// GM-68 (owner, 2026-12-14: "about 1.5 days, high quality"). The free tier allows 60 requests a day
// on the good models, but each takes 250,000 tokens a minute. So one request reads SEVERAL
// programs: a group. Two things make this faster without reading less:
//   - programs of one university share pages (enrolment statute, uni-assist page, regulations).
//     In one group such a page is sent ONCE. Measured on all programs: 25M tokens one by one, 15M
//     with pages shared per university.
//   - small programs (35 universities have one) fill the rest of a request.
// Everything after the answer is the same as for one program: each program's facts go through the
// same fact rules and the same quote check, against that program's OWN pages only, and each
// program gets its own stored run. A program missing from the answer is stored as failed and read
// again later.

// About 200k tokens of page text (German and English average about 3.5 characters a token), under
// the free 250k tokens a minute with room for the instructions.
export const GROUP_MAX_CHARS = 700_000;
// Each answer takes about 3k to 6k tokens; 7 of them stay under the 65k output limit
// (models API, 2026-12-14) with room for the model's thinking. 7, not 6: with the noise cut
// (trim.ts) all programs fit in 120 requests, 2 days of the free quota (owner: "2 days").
export const GROUP_MAX_PROGRAMS = 7;
// The models' output limit (models API, 2026-12-14): the thinking plus up to 7 answers.
export const GROUP_MAX_OUTPUT_TOKENS = 65_536;

export interface ReadyProgram {
  programId: string;
  program: ProgramInfo;
  selection: PageSelection;
}

export interface Group {
  programs: ReadyProgram[];
  // The pages of all programs, each once, with the id the model cites (P1, P2...).
  pages: ChosenPage[];
  // Per program: its own pages, with those same ids.
  pagesOf: Map<string, ChosenPage[]>;
  chars: number;
}

// Programs in the order given (callers sort by university) are added to the current group while
// its shared text stays under the limit; otherwise a new group starts. A program bigger than the
// limit on its own is a group of one (its own page cap, select-pages.ts, still holds).
export function packGroups(
  ready: ReadyProgram[],
  maxChars: number = GROUP_MAX_CHARS,
  maxPrograms: number = GROUP_MAX_PROGRAMS,
): Group[] {
  const groups: Group[] = [];
  let current: ReadyProgram[] = [];
  const charsOf = (list: ReadyProgram[]) => {
    const seen = new Map<string, number>();
    for (const r of list)
      for (const p of r.selection.pages) seen.set(p.versionId, p.text.length);
    return [...seen.values()].reduce((a, b) => a + b, 0);
  };
  for (const r of ready) {
    const next = [...current, r];
    if (
      current.length > 0 &&
      (next.length > maxPrograms || charsOf(next) > maxChars)
    ) {
      groups.push(buildGroup(current));
      current = [r];
    } else current = next;
  }
  if (current.length > 0) groups.push(buildGroup(current));
  return groups;
}

export function buildGroup(programs: ReadyProgram[]): Group {
  const idOf = new Map<string, string>();
  const pages: ChosenPage[] = [];
  const pagesOf = new Map<string, ChosenPage[]>();
  for (const r of programs) {
    const own: ChosenPage[] = [];
    for (const p of r.selection.pages) {
      let id = idOf.get(p.versionId);
      if (!id) {
        id = `P${pages.length + 1}`;
        idOf.set(p.versionId, id);
        pages.push({ ...p, id });
      }
      own.push({ ...p, id });
    }
    pagesOf.set(r.programId, own);
  }
  return {
    programs,
    pages,
    pagesOf,
    chars: pages.reduce((a, p) => a + p.text.length, 0),
  };
}

// The letter each program is cited by: A, B, C...
export const letterOf = (i: number) => String.fromCharCode(65 + i);

export const GROUP_RULES = `

SEVERAL PROGRAMS IN ONE REQUEST
This request holds several programs, named A, B, C... Each program lists the pages that belong to it. Some pages belong to several programs (e.g. a statute for all master's programs of the university).
- Answer with one entry per program in "programs", with "program" set to its letter, and the same topics as for a single program.
- For each program use ONLY the pages listed for it. Never move a fact from one program to another. A rule on a page that applies to several of the listed programs is reported under each of them, each time with its quote.
- Read every program as carefully as if it were the only one: report every topic and every document its pages mention.`;

export const GROUP_SYSTEM_PROMPT = SYSTEM_PROMPT + GROUP_RULES;

export const GroupAnswerSchema = z.object({
  programs: z.array(
    AnswerSchema.extend({
      program: z.string().describe('The letter of the program: A, B, C...'),
    }),
  ),
});

function pageBlock(page: ChosenPage): string {
  return `<page id="${page.id}" url="${page.url}" kind="${page.isPdf ? 'pdf' : 'web page'}">\n${page.text}\n</page>`;
}

export function buildGroupMessage(group: Group): string {
  const lines = group.programs.map((r, i) => {
    const own = group.pagesOf.get(r.programId) ?? [];
    return `PROGRAM ${letterOf(i)}: ${r.program.name} | UNIVERSITY: ${r.program.university} | WEBSITE: ${r.program.officialUrl ?? 'unknown'} | ITS PAGES: ${own.map((p) => p.id).join(', ')}`;
  });
  return [
    `${group.programs.length} PROGRAMS. Answer one entry per program.`,
    ...lines,
    '',
    `${group.pages.length} PAGES FOLLOW. Cite them by id.`,
    '',
    ...group.pages.map(pageBlock),
  ].join('\n');
}

// Parses the whole answer; null with the reason when it is not the group shape.
function parseGroup(
  text: string,
): { ok: true; byLetter: Map<string, Answer> } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'answer is not valid JSON' };
  }
  const parsed = GroupAnswerSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: `answer does not fit the schema (${first.path.join('.')}: ${first.message})`,
    };
  }
  const byLetter = new Map<string, Answer>();
  for (const entry of parsed.data.programs) {
    const { program, ...answer } = entry;
    const letter = program.trim().toUpperCase();
    // A letter answered twice is ambiguous: the first one is kept.
    if (!byLetter.has(letter)) byLetter.set(letter, answer);
  }
  return { ok: true, byLetter };
}

// Reads one group with one model and stores one run per program.
export async function extractGroup(
  deps: Pick<RunDeps, 'store' | 'client' | 'model'>,
  group: Group,
): Promise<{ programId: string; outcome: RunOutcome }[]> {
  const user = buildGroupMessage(group);
  let usage: Usage = NO_USAGE;
  let answeredBy = deps.model;
  let byLetter: Map<string, Answer> | null = null;
  let error: string | null = null;
  let attempts = 0;

  while (attempts < MAX_ATTEMPTS && byLetter === null) {
    attempts++;
    const reply = await deps.client.extract({
      model: deps.model,
      system: GROUP_SYSTEM_PROMPT,
      user,
      schema: GroupAnswerSchema,
      maxOutputTokens: GROUP_MAX_OUTPUT_TOKENS,
    });
    if (reply.kind === 'bad_request') {
      error = `request rejected by the API: ${reply.detail}`;
      break;
    }
    usage = addUsage(usage, reply.usage);
    answeredBy = reply.model;
    if (reply.kind === 'refusal') {
      error = `the model declined (${reply.detail})`;
      break;
    }
    if (reply.stopReason === 'max_tokens') {
      error = 'answer cut off at the token limit';
      continue;
    }
    const parsed = parseGroup(reply.text);
    if (parsed.ok) {
      byLetter = parsed.byLetter;
      error = null;
    } else error = parsed.error;
  }

  // Tokens are shared by the programs of the request, in proportion to their own text (a shared
  // page counts for each program that has it, so the shares add up to the whole request).
  const ownChars = group.programs.reduce((a, r) => a + r.selection.chars, 0);
  const share = (r: ReadyProgram) =>
    ownChars > 0 ? r.selection.chars / ownChars : 1 / group.programs.length;
  const results: { programId: string; outcome: RunOutcome }[] = [];
  for (const [i, r] of group.programs.entries()) {
    const own = group.pagesOf.get(r.programId) ?? [];
    const answer = byLetter?.get(letterOf(i)) ?? null;
    const runError = answer
      ? null
      : (error ?? `program ${letterOf(i)} is missing from the answer`);
    const checked = answer
      ? checkFacts(answer, own)
      : { facts: [], dropped: {} };
    const part: Usage = {
      inputTokens: Math.round(usage.inputTokens * share(r)),
      outputTokens: Math.round(usage.outputTokens * share(r)),
      cacheReadTokens: Math.round(usage.cacheReadTokens * share(r)),
      cacheWriteTokens: Math.round(usage.cacheWriteTokens * share(r)),
    };
    const cost = costUsd(answeredBy, part) ?? 0;
    const pageVersionIds = own.map((p) => p.versionId);
    const extractionId = await deps.store.saveExtraction({
      programId: r.programId,
      status: answer ? 'succeeded' : 'failed',
      // The group instructions and this program's pages: the same program in another group with
      // the same pages is the same question.
      inputHash: inputHash(GROUP_SYSTEM_PROMPT, answeredBy, pageVersionIds),
      promptVersion: PROMPT_VERSION,
      model: answeredBy,
      pageVersionIds,
      pagesSkipped: r.selection.skipped,
      inputTokens: part.inputTokens + part.cacheWriteTokens,
      outputTokens: part.outputTokens,
      cacheReadTokens: part.cacheReadTokens,
      costUsd: cost,
      attempts,
      error: runError,
      factsDropped: checked.dropped,
      facts: checked.facts,
    });
    results.push({
      programId: r.programId,
      outcome: {
        kind: answer ? 'succeeded' : 'failed',
        extractionId,
        facts: checked.facts.length,
        dropped: Object.values(checked.dropped).reduce((a, b) => a + b, 0),
        error: runError,
        costUsd: cost,
      },
    });
  }
  return results;
}

// Prepares programs for grouping: the ones with pages to read, sorted by university so programs
// that share pages land in the same group. The others come back with their outcome (no website...).
export async function prepareForGroups(
  store: RunDeps['store'],
  programIds: string[],
): Promise<{
  ready: ReadyProgram[];
  notReady: { programId: string; outcome: RunOutcome }[];
}> {
  const ready: ReadyProgram[] = [];
  const notReady: { programId: string; outcome: RunOutcome }[] = [];
  for (const programId of programIds) {
    // The model name only feeds the single-program hash, which grouping does not use.
    const prepared = await prepareProgram(store, programId, 'group');
    if (prepared.kind === 'ready')
      ready.push({
        programId,
        program: prepared.program,
        selection: prepared.selection,
      });
    else notReady.push({ programId, outcome: { kind: prepared.kind } });
  }
  ready.sort(
    (a, b) =>
      a.program.university.localeCompare(b.program.university) ||
      a.program.name.localeCompare(b.program.name),
  );
  return { ready, notReady };
}
