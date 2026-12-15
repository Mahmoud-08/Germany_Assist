import {
  addUsage,
  costUsd,
  NO_USAGE,
  type ExtractClient,
  type Usage,
} from './client.js';
import {
  buildUserMessage,
  inputHash,
  PROMPT_VERSION,
  SYSTEM_PROMPT,
} from './prompt.js';
import { findQuote } from './quote-check.js';
import {
  AnswerSchema,
  checkFactValue,
  MAX_QUOTE_LENGTH,
  MIN_QUOTE_LENGTH,
  TOPICS,
  type Answer,
  type DropReason,
} from './schema.js';
import {
  choosePages,
  MAX_INPUT_CHARS,
  type ChosenPage,
} from './select-pages.js';
import type { ExtractStore, FactToSave } from './store.js';
import type { ProgramInfo } from './prompt.js';
import type {
  PageCandidate,
  PageSelection,
  SkippedPage,
} from './select-pages.js';
import { trimPage } from './trim.js';

// One program, start to finish (GM-31). The rule of the ticket lives here:
//   invalid output is retried or discarded, never stored.
//
// "Invalid" comes in two sizes:
//   - the whole ANSWER: not JSON, does not fit the schema, or cut off (max_tokens). Asked once
//     more; if the second answer is invalid too, the run is stored as `failed` with the reason
//     and NO facts. The invalid text itself is never stored.
//   - one FACT: its page id is unknown, its quote is not on that page, or its value breaks a rule
//     (schema.ts). Only that fact is dropped and counted; the valid facts of the answer are kept.

export const MAX_ATTEMPTS = 2;

export type RunOutcome =
  | { kind: 'program_not_found' }
  | { kind: 'no_website' }
  | { kind: 'no_text' }
  | { kind: 'skipped_same_input' }
  | {
      kind: 'succeeded' | 'failed';
      extractionId: string;
      facts: number;
      dropped: number;
      error: string | null;
      costUsd: number;
    };

export interface RunDeps {
  store: Pick<ExtractStore, 'programInput' | 'hasSucceeded' | 'saveExtraction'>;
  client: ExtractClient;
  model: string;
  maxChars?: number;
}

export type ParsedAnswer =
  { ok: true; answer: Answer } | { ok: false; error: string };

export function parseAnswer(text: string): ParsedAnswer {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'answer is not valid JSON' };
  }
  const parsed = AnswerSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: `answer does not fit the schema (${first.path.join('.')}: ${first.message})`,
    };
  }
  return { ok: true, answer: parsed.data };
}

// Every fact of a valid answer through the fact rules and the quote check.
export function checkFacts(
  answer: Answer,
  pages: ChosenPage[],
): { facts: FactToSave[]; dropped: Record<string, number> } {
  const byId = new Map(pages.map((p) => [p.id, p]));
  const facts: FactToSave[] = [];
  const dropped: Record<string, number> = {};
  const drop = (reason: DropReason) => {
    dropped[reason] = (dropped[reason] ?? 0) + 1;
  };

  for (const topic of TOPICS) {
    for (const fact of answer[topic]) {
      const page = byId.get(fact.pageId.trim());
      const quote = fact.quote.trim();
      if (!page) {
        drop('unknown_page');
        continue;
      }
      if (quote.length < MIN_QUOTE_LENGTH) {
        drop('quote_too_short');
        continue;
      }
      if (quote.length > MAX_QUOTE_LENGTH) {
        drop('quote_too_long');
        continue;
      }
      const value = checkFactValue(topic, fact);
      if (!value.ok) {
        drop(value.reason);
        continue;
      }
      const match = findQuote(quote, page.text, page.isPdf);
      if (!match.found) {
        drop('quote_not_found');
        continue;
      }
      // One contact per program (owner, 2026-12-11): the model ranks them best first, so the
      // first one that passes every check is kept and the rest are counted, not stored.
      if (
        topic === 'admissions_contact' &&
        facts.some((f) => f.topic === 'admissions_contact')
      ) {
        drop('extra_contact');
        continue;
      }
      facts.push({
        topic,
        status: fact.status,
        value: value.value,
        quote,
        pageVersionId: page.versionId,
        pdfPage: match.pdfPage,
        note: fact.note?.trim() || null,
      });
    }
  }
  return { facts, dropped };
}

// Everything a run needs before any model is asked: the pages chosen for the program, the message
// built from them, and the input hash. The API run, the by-hand export and the by-hand import all
// start here, so all three see exactly the same pages with the same ids (P1, P2, ...).
export type Prepared =
  | { kind: 'program_not_found' | 'no_website' | 'no_text' }
  | {
      kind: 'ready';
      program: ProgramInfo;
      selection: PageSelection;
      user: string;
      pageVersionIds: string[];
      hash: string;
    };

export async function prepareProgram(
  store: Pick<ExtractStore, 'programInput'>,
  programId: string,
  model: string,
  maxChars: number = MAX_INPUT_CHARS,
): Promise<Prepared> {
  const input = await store.programInput(programId);
  if (!input) return { kind: 'program_not_found' };
  if (!input.hasWebsite) return { kind: 'no_website' };
  // GM-68: the noise is cut BEFORE the cap, so the room it frees goes to pages that matter.
  const candidates: PageCandidate[] = [];
  const handbooks: SkippedPage[] = [];
  for (const c of input.candidates) {
    const trimmed = trimPage(c);
    if (trimmed.kind === 'dropped')
      handbooks.push({
        pageId: c.pageId,
        url: c.url,
        chars: c.text.length,
        reason: trimmed.reason,
      });
    else candidates.push({ ...c, text: trimmed.text });
  }
  const chosen = choosePages(candidates, maxChars);
  const selection = { ...chosen, skipped: [...chosen.skipped, ...handbooks] };
  if (selection.pages.length === 0) return { kind: 'no_text' };
  const pageVersionIds = selection.pages.map((p) => p.versionId);
  return {
    kind: 'ready',
    program: input.program,
    selection,
    user: buildUserMessage(input.program, selection.pages),
    pageVersionIds,
    hash: inputHash(SYSTEM_PROMPT, model, pageVersionIds),
  };
}

export async function extractProgram(
  deps: RunDeps,
  programId: string,
  options: { force?: boolean } = {},
): Promise<RunOutcome> {
  const prepared = await prepareProgram(
    deps.store,
    programId,
    deps.model,
    deps.maxChars,
  );
  if (prepared.kind !== 'ready') return { kind: prepared.kind };
  const { selection, user, pageVersionIds, hash } = prepared;
  if (!options.force && (await deps.store.hasSucceeded(programId, hash))) {
    return { kind: 'skipped_same_input' };
  }

  let usage: Usage = NO_USAGE;
  let answeredBy = deps.model;
  let answer: Answer | null = null;
  let error: string | null = null;
  let attempts = 0;

  while (attempts < MAX_ATTEMPTS && answer === null) {
    attempts++;
    const reply = await deps.client.extract({
      model: deps.model,
      system: SYSTEM_PROMPT,
      user,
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
    const parsed = parseAnswer(reply.text);
    if (parsed.ok) {
      answer = parsed.answer;
      error = null;
    } else {
      error = parsed.error;
    }
  }

  const checked = answer
    ? checkFacts(answer, selection.pages)
    : { facts: [], dropped: {} };
  const cost = costUsd(answeredBy, usage) ?? 0;
  const extractionId = await deps.store.saveExtraction({
    programId,
    status: answer ? 'succeeded' : 'failed',
    inputHash: hash,
    promptVersion: PROMPT_VERSION,
    model: answeredBy,
    pageVersionIds,
    pagesSkipped: selection.skipped,
    inputTokens: usage.inputTokens + usage.cacheWriteTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens,
    costUsd: cost,
    attempts,
    error: answer ? null : error,
    factsDropped: checked.dropped,
    facts: checked.facts,
  });
  return {
    kind: answer ? 'succeeded' : 'failed',
    extractionId,
    facts: checked.facts.length,
    dropped: Object.values(checked.dropped).reduce((a, b) => a + b, 0),
    error: answer ? null : error,
    costUsd: cost,
  };
}
