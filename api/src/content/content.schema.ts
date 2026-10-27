// Shape of the content files in api/content/ (steps.yaml, documents.yaml).
// Plain validation, no database: a bad file stops the import with a message that names
// the item, so a typo never reaches the database.
import { z } from 'zod';

const yesNoUnknown = z.enum(['yes', 'no', 'unknown']);
const key = z
  .string()
  .regex(/^[a-z0-9_]+$/, 'use lowercase letters, digits and _');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');

// Every item cites where it comes from. `url: first-hand` marks the owner's own experience
// (no official page yet); the quote then says what was reported and when.
const source = z.object({
  url: z.string().min(1),
  quote: z.string().min(1),
  checked_at: isoDate, // the day this source was read or the owner reported it
});

const cost = z
  .object({
    min: z.number().nonnegative(),
    max: z.number().nonnegative(),
    currency: z.enum(['EUR', 'EGP']),
  })
  .refine((c) => c.min <= c.max, 'cost.min must not be above cost.max');

// Arabic version of our own text (GM-18b). Every part is optional: a missing part falls back to
// English. Not translated, on purpose: source quotes, URLs, German and official terms.
// tips / warnings must line up one to one with the English lists (checked in checkContent).
const stepAr = z.object({
  title: z.string().min(1).optional(),
  where_ar: z.string().min(1).optional(), // Egyptian places show in Arabic in both languages
  phase: z.string().min(1).optional(),
  applies_to: z.string().min(1).optional(),
  tips: z.array(z.string().min(1)).optional(),
  warnings: z.array(z.string().min(1)).optional(),
});

const documentAr = z.object({
  name: z.string().min(1).optional(),
  notes: z.string().min(1).optional(),
});

// When a step applies (GM-19). All keys given must match. No "when" = always required.
// Unknown keys are rejected, so a typo cannot silently switch a rule off.
export const routes = ['uni_assist', 'direct', 'unknown'] as const;
const when = z
  .object({
    university_kind: z.enum(['public', 'private']).optional(), // from the student's profile
    route: z.array(z.enum(routes)).min(1).optional(), // a shortlisted program has one of these routes
    language_test: z.literal(true).optional(), // a shortlisted program asks for a language level
  })
  .strict();
export type StepWhen = z.infer<typeof when>;

const step = z.object({
  key,
  title: z.string().min(1),
  phase: z.string().min(1), // display name of the phase, e.g. "Attestation in Egypt"
  phase_order: z.number().int().nonnegative(), // sort order of the phase; steps are ordered by dependencies inside it
  where: z.string().min(1).optional(),
  cost: cost.optional(), // omitted = unknown
  estimated_days: z.number().int().positive().optional(), // omitted = unknown
  depends_on: z.array(key).default([]), // all of these must be done first
  depends_on_any: z.array(key).default([]), // at least one of these must be done first
  applies_to: z.string().min(1).optional(), // e.g. "private universities only" (display text)
  when: when.optional(), // the same rule as a machine-readable condition
  tips: z.array(z.string().min(1)).default([]),
  warnings: z.array(z.string().min(1)).default([]),
  verified_at: isoDate.optional(), // set only when an official page confirms it; omitted = not verified (first-hand)
  ar: stepAr.optional(),
  source,
});

const document = z.object({
  key,
  name: z.string().min(1),
  needs_translation: yesNoUnknown.default('unknown'),
  needs_attestation: yesNoUnknown.default('unknown'),
  notes: z.string().min(1).optional(),
  steps: z.array(key).default([]), // steps that produce or process this document
  ar: documentAr.optional(),
  source,
});

export const stepsFileSchema = z.object({ steps: z.array(step) });
export const documentsFileSchema = z.object({ documents: z.array(document) });

export type StepItem = z.infer<typeof step>;
export type DocumentItem = z.infer<typeof document>;

export interface Content {
  steps: StepItem[];
  documents: DocumentItem[];
}

function duplicates(keys: string[]): string[] {
  return keys.filter((k, i) => keys.indexOf(k) !== i);
}

// Checks that need both files at once. Returns a list of problems (empty = fine).
export function checkContent({ steps, documents }: Content): string[] {
  const problems: string[] = [];
  const stepKeys = new Set(steps.map((s) => s.key));

  for (const k of duplicates(steps.map((s) => s.key))) {
    problems.push(`steps: duplicate key "${k}"`);
  }
  for (const k of duplicates(documents.map((d) => d.key))) {
    problems.push(`documents: duplicate key "${k}"`);
  }
  for (const s of steps) {
    for (const dep of [...s.depends_on, ...s.depends_on_any]) {
      if (!stepKeys.has(dep)) {
        problems.push(`step "${s.key}": unknown step "${dep}" in depends_on`);
      }
      if (dep === s.key) problems.push(`step "${s.key}": depends on itself`);
    }
  }
  // A shifted or missing Arabic tip would show the wrong advice, so the lists must match in length.
  for (const s of steps) {
    for (const list of ['tips', 'warnings'] as const) {
      const ar = s.ar?.[list];
      if (ar && ar.length !== s[list].length) {
        problems.push(
          `step "${s.key}": ar.${list} has ${ar.length} items, English has ${s[list].length}`,
        );
      }
    }
  }
  for (const d of documents) {
    for (const k of d.steps) {
      if (!stepKeys.has(k)) {
        problems.push(`document "${d.key}": unknown step "${k}"`);
      }
    }
  }

  const cycle = findCycle(steps);
  if (cycle) problems.push(`steps: dependency cycle ${cycle.join(' -> ')}`);
  return problems;
}

// Depth-first search over depends_on (hard dependencies only). Returns one cycle, or null.
function findCycle(steps: StepItem[]): string[] | null {
  const deps = new Map(steps.map((s) => [s.key, s.depends_on]));
  const done = new Set<string>();

  const visit = (k: string, path: string[]): string[] | null => {
    if (path.includes(k)) return [...path.slice(path.indexOf(k)), k];
    if (done.has(k)) return null;
    for (const next of deps.get(k) ?? []) {
      const found = visit(next, [...path, k]);
      if (found) return found;
    }
    done.add(k);
    return null;
  };

  for (const s of steps) {
    const found = visit(s.key, []);
    if (found) return found;
  }
  return null;
}
