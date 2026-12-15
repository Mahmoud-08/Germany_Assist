// Shape of the content files in app/api/content/ (steps.yaml, documents.yaml).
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
    // GM-65: only when the fee comes from somewhere else than the step's own source. A first-hand
    // fee on an official step must not look official.
    source: source.optional(),
  })
  .refine((c) => c.min <= c.max, 'cost.min must not be above cost.max');

// GM-65: a building the student has to go to. The location is its Google Maps listing, never a
// typed address. No map_url = the screen says "not known" and shows `ask`. Strict, so a typo
// cannot silently drop a link.
const place = z
  .object({
    name: z.string().min(1),
    name_ar: z.string().min(1), // Egyptian places show in Arabic in both languages
    map_url: z.url().optional(),
    hours: z.string().min(1).optional(),
    ask: z.string().min(1).optional(), // who to ask for what we do not know
    ask_ar: z.string().min(1).optional(),
    source,
  })
  .strict()
  .refine(
    (p) => p.map_url !== undefined || p.ask !== undefined,
    'give map_url, or ask (who knows where it is)',
  );

// GM-65: pages the student opens. `checked_at` missing = we have not opened it ourselves.
const link = z
  .object({
    name: z.string().min(1),
    url: z.url(),
    checked_at: isoDate.optional(),
  })
  .strict();

// What the links are, so the screen can head them honestly.
export const linkKinds = ['booking', 'official', 'provider_examples'] as const;

// GM-65: where a document comes from. `source` may be left out only for things that need no
// research ("you write it yourself"); a test lists which documents those are.
const whereToGet = z
  .object({
    office: z.string().min(1),
    how: z.string().min(1).optional(),
    source: source.optional(),
  })
  .strict();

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
  where_to_get: z
    .object({
      office: z.string().min(1),
      how: z.string().min(1).optional(),
    })
    .strict()
    .optional(),
});

// anabin's rating of an institution (GM-23b). Backend only: the API never sends it to the web.
// h_plus = H+, h_plus_minus = H +/-, h_minus = H - (anabin: not recognised by the Egyptian
// Supreme Council, degrees cannot be evaluated). We have not confirmed what H +/- means.
export const anabinStatuses = ['h_plus', 'h_plus_minus', 'h_minus'] as const;
// The form's own answer for a university that is not in the list: status unknown.
export const OTHER_UNIVERSITY = 'other';
export type AnabinStatus = (typeof anabinStatuses)[number];

// When a step applies (GM-19). All keys given must match. No "when" = always required.
// Unknown keys are rejected, so a typo cannot silently switch a rule off.
export const routes = ['uni_assist', 'direct', 'unknown'] as const;
const when = z
  .object({
    university_kind: z.enum(['public', 'private']).optional(), // from the student's profile
    route: z.array(z.enum(routes)).min(1).optional(), // a shortlisted program has one of these routes
    language_test: z.literal(true).optional(), // a shortlisted program asks for a language level
    // GM-23b. The step is never dropped: required for these anabin ratings, conditional for
    // all others (a listed university can still have an unlisted degree).
    required_if_anabin_status: z
      .array(z.enum(anabinStatuses))
      .min(1)
      .optional(),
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
  estimated_days_source: source.optional(), // same idea as cost.source
  places: z.array(place).default([]),
  links: z.array(link).default([]),
  links_kind: z.enum(linkKinds).optional(),
  depends_on: z.array(key).default([]), // all of these must be done first
  depends_on_any: z.array(key).default([]), // at least one of these must be done first
  applies_to: z.string().min(1).optional(), // e.g. "private universities only" (display text)
  when: when.optional(), // the same rule as a machine-readable condition
  // GM-43: steps with the same value are alternatives (the registrar stamp or the Higher Education
  // stamp): only one applies to a student, so the checklist lets them tick one and counts the
  // group as one step in the progress.
  choose_one: key.optional(),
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
  where_to_get: whereToGet.optional(), // omitted = not known
  steps: z.array(key).default([]), // steps that produce or process this document
  ar: documentAr.optional(),
  source,
});

const university = z.object({
  key,
  name: z.string().min(1), // English name; the transliterated one when anabin has no English
  name_ar: z.string().min(1).optional(), // omitted = anabin has none; the web falls back to English
  anabin_name: z.string().min(1), // the name as anabin lists it, to type into its search
  status: z.enum(anabinStatuses),
  kind: z.enum(['state', 'private', 'joint', 'special', 'non_accredited']), // anabin's institution type
  former_names: z.array(z.string().min(1)).default([]), // renames, e.g. Helwan -> Capital
  source,
});

export const stepsFileSchema = z.object({ steps: z.array(step) });
export const documentsFileSchema = z.object({ documents: z.array(document) });
export const universitiesFileSchema = z.object({
  universities: z.array(university),
});

export type StepItem = z.infer<typeof step>;
export type DocumentItem = z.infer<typeof document>;
export type UniversityItem = z.infer<typeof university>;

export interface Content {
  steps: StepItem[];
  documents: DocumentItem[];
  universities: UniversityItem[];
}

function duplicates(keys: string[]): string[] {
  return keys.filter((k, i) => keys.indexOf(k) !== i);
}

// Checks that need both files at once. Returns a list of problems (empty = fine).
export function checkContent({
  steps,
  documents,
  universities,
}: Content): string[] {
  const problems: string[] = [];
  const stepKeys = new Set(steps.map((s) => s.key));

  for (const k of duplicates(steps.map((s) => s.key))) {
    problems.push(`steps: duplicate key "${k}"`);
  }
  for (const k of duplicates(documents.map((d) => d.key))) {
    problems.push(`documents: duplicate key "${k}"`);
  }
  for (const k of duplicates(universities.map((u) => u.key))) {
    problems.push(`universities: duplicate key "${k}"`);
  }
  if (universities.some((u) => u.key === OTHER_UNIVERSITY)) {
    problems.push(`universities: key "${OTHER_UNIVERSITY}" is reserved`);
  }
  // A former name that is another university's current name would make a search ambiguous.
  const names = new Set(universities.map((u) => u.name.toLowerCase()));
  for (const u of universities) {
    for (const f of u.former_names) {
      if (names.has(f.toLowerCase())) {
        problems.push(
          `university "${u.key}": former name "${f}" is a current name`,
        );
      }
    }
  }
  for (const s of steps) {
    for (const dep of [...s.depends_on, ...s.depends_on_any]) {
      if (!stepKeys.has(dep)) {
        problems.push(`step "${s.key}": unknown step "${dep}" in depends_on`);
      }
      if (dep === s.key) problems.push(`step "${s.key}": depends on itself`);
    }
  }
  const groups = new Map<string, number>();
  for (const s of steps) {
    if (s.choose_one)
      groups.set(s.choose_one, (groups.get(s.choose_one) ?? 0) + 1);
  }
  for (const [group, count] of groups) {
    if (count < 2) {
      problems.push(
        `choose_one "${group}": needs at least two steps, has ${count}`,
      );
    }
  }
  for (const s of steps) {
    if (s.links.length > 0 !== (s.links_kind !== undefined)) {
      problems.push(`step "${s.key}": links and links_kind go together`);
    }
    if (s.estimated_days_source && s.estimated_days === undefined) {
      problems.push(
        `step "${s.key}": estimated_days_source without estimated_days`,
      );
    }
  }
  for (const d of documents) {
    if (d.ar?.where_to_get && !d.where_to_get) {
      problems.push(
        `document "${d.key}": ar.where_to_get without where_to_get`,
      );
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
