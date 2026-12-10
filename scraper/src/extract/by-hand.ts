import { z } from 'zod';
import { SYSTEM_PROMPT, PROMPT_VERSION } from './prompt.js';
import { checkFacts, parseAnswer, prepareProgram } from './run.js';
import { NO_USAGE } from './client.js';
import type { ExtractStore } from './store.js';

// Running the extraction without the API (GM-31, "plan A" in docs/extraction-options.md): a person
// (or Claude Code) reads one program's pages and writes the answer into a JSON file, then
// `extract:import` stores it. The point is that the SAME checks run as for an API answer: the
// answer must fit the schema, every fact must pass the fact rules, and every quote must be found
// in the stored text of the page it cites. An invalid answer is rejected and nothing is stored.
//
//   export: the pages of one program, exactly as the API run would send them, plus the input hash.
//   import: the answer file, tied to that hash, so it cannot be applied to different pages.

export interface ExportedInput {
  programId: string;
  program: string;
  university: string;
  // Goes into the answer file unchanged.
  inputHash: string;
  model: string;
  systemPrompt: string;
  // The message with every page, cited by id (P1, P2, ...).
  userMessage: string;
  pages: {
    id: string;
    url: string;
    level: number;
    isPdf: boolean;
    chars: number;
  }[];
  skipped: { url: string; chars: number; reason: string }[];
}

export type ExportOutcome =
  | { kind: 'program_not_found' | 'no_website' | 'no_text' }
  | { kind: 'ready'; input: ExportedInput };

export async function exportInput(
  store: Pick<ExtractStore, 'programInput'>,
  programId: string,
  model: string,
): Promise<ExportOutcome> {
  const prepared = await prepareProgram(store, programId, model);
  if (prepared.kind !== 'ready') return { kind: prepared.kind };
  return {
    kind: 'ready',
    input: {
      programId,
      program: prepared.program.name,
      university: prepared.program.university,
      inputHash: prepared.hash,
      model,
      systemPrompt: SYSTEM_PROMPT,
      userMessage: prepared.user,
      pages: prepared.selection.pages.map((p) => ({
        id: p.id,
        url: p.url,
        level: p.level,
        isPdf: p.isPdf,
        chars: p.text.length,
      })),
      skipped: prepared.selection.skipped.map((s) => ({
        url: s.url,
        chars: s.chars,
        reason: s.reason,
      })),
    },
  };
}

// The file a person writes. `answer` has the same shape as the API's answer (schema.ts).
export const AnswerFileSchema = z.object({
  programId: z.string().min(1),
  // Who answered, e.g. "by-hand:claude-sonnet-5-5". Stored as the run's model. It is part of the
  // input hash, so it must be the same label that was used for the export.
  model: z.string().min(1),
  inputHash: z.string().min(1),
  answer: z.unknown(),
});

export type ImportOutcome =
  | { kind: 'rejected'; error: string }
  | {
      kind: 'checked' | 'stored';
      facts: number;
      dropped: Record<string, number>;
      extractionId?: string;
      byTopic: Record<string, number>;
    };

export async function importAnswer(
  deps: { store: Pick<ExtractStore, 'programInput' | 'saveExtraction'> },
  file: unknown,
  options: { dryRun?: boolean } = {},
): Promise<ImportOutcome> {
  const parsedFile = AnswerFileSchema.safeParse(file);
  if (!parsedFile.success) {
    const issue = parsedFile.error.issues[0];
    return {
      kind: 'rejected',
      error: `answer file is not valid (${issue.path.join('.')}: ${issue.message})`,
    };
  }
  const { programId, model, inputHash, answer } = parsedFile.data;

  // The pages must be the ones that were exported: the ids P1, P2, ... mean those pages only.
  const prepared = await prepareProgram(deps.store, programId, model);
  if (prepared.kind !== 'ready') {
    return {
      kind: 'rejected',
      error: `program cannot be read: ${prepared.kind}`,
    };
  }
  if (prepared.hash !== inputHash) {
    return {
      kind: 'rejected',
      error:
        'the stored pages (or the prompt or model label) changed since the export: export again and redo the answer',
    };
  }

  // The same validation as for an API answer. An invalid answer is rejected, nothing is stored.
  const parsed = parseAnswer(JSON.stringify(answer));
  if (!parsed.ok) return { kind: 'rejected', error: parsed.error };

  const checked = checkFacts(parsed.answer, prepared.selection.pages);
  const byTopic: Record<string, number> = {};
  for (const f of checked.facts) byTopic[f.topic] = (byTopic[f.topic] ?? 0) + 1;
  if (options.dryRun) {
    return {
      kind: 'checked',
      facts: checked.facts.length,
      dropped: checked.dropped,
      byTopic,
    };
  }

  const extractionId = await deps.store.saveExtraction({
    programId,
    status: 'succeeded',
    inputHash,
    promptVersion: PROMPT_VERSION,
    model,
    pageVersionIds: prepared.pageVersionIds,
    pagesSkipped: prepared.selection.skipped,
    inputTokens: NO_USAGE.inputTokens,
    outputTokens: NO_USAGE.outputTokens,
    cacheReadTokens: NO_USAGE.cacheReadTokens,
    costUsd: 0,
    attempts: 1,
    error: null,
    factsDropped: checked.dropped,
    facts: checked.facts,
  });
  return {
    kind: 'stored',
    facts: checked.facts.length,
    dropped: checked.dropped,
    extractionId,
    byTopic,
  };
}
