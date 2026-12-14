// GM-68: the "Additional documents" section of the program page. Turns the facts the extraction
// stored (scraper, prompt v3: topic `document` and `admissions_contact`) into the owner's fixed
// checklist. Plain code, no AI: the same facts always give the same list.
//
// Rules (docs/plans/gm-65-68-university-extraction.md):
// - All 17 standard items are always listed, so the student sees what was NOT found too.
// - Silence is "not_stated", never "not_required". "not_required" only from a page that says so.
// - Several facts for one item (two pages, two versions): any "yes" that is not optional makes it
//   required; only optional "yes" facts make it optional; otherwise an explicit "no" makes it not
//   required; otherwise a fact marked unknown makes it unclear. Every source is kept.
// - Everything stays unverified: these facts were read by a model and quote-checked by code, but no
//   person has checked them yet.

export const STANDARD_ITEMS = [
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

export type StandardItem = (typeof STANDARD_ITEMS)[number];

export type ItemStatus =
  'required' | 'optional' | 'not_required' | 'unclear' | 'not_stated';

export interface DocumentSource {
  status: 'yes' | 'no' | 'unknown';
  nameAsWritten: string;
  description: string;
  optional: boolean;
  quote: string;
  url: string;
  pdfPage: number | null;
  fetchedAt: Date;
}

export interface DocumentItem {
  kind: StandardItem | 'other';
  // For `other` items: the name as the page gives it. For standard items: null (the web app has
  // the label).
  name: string | null;
  status: ItemStatus;
  sources: DocumentSource[];
}

export interface AdmissionsContact {
  email: string;
  office: string | null;
  quote: string;
  url: string;
  fetchedAt: Date;
}

export interface UniversityDocuments {
  // When the extraction ran, and which model read the pages. Null when the program was not read yet.
  readAt: Date | null;
  model: string | null;
  items: DocumentItem[];
  extras: DocumentItem[];
  admissionsContact: AdmissionsContact | null;
}

// One stored fact as the service loads it.
export interface StoredFact {
  topic: string;
  status: 'yes' | 'no' | 'unknown';
  value: unknown;
  quote: string;
  pdfPage: number | null;
  url: string;
  fetchedAt: Date;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

export function statusOf(sources: DocumentSource[]): ItemStatus {
  if (sources.length === 0) return 'not_stated';
  const yes = sources.filter((s) => s.status === 'yes');
  if (yes.some((s) => !s.optional)) return 'required';
  if (yes.length > 0) return 'optional';
  if (sources.some((s) => s.status === 'no')) return 'not_required';
  return 'unclear';
}

function sourceOf(f: StoredFact): DocumentSource | null {
  if (!isRecord(f.value)) return null;
  return {
    status: f.status,
    nameAsWritten: str(f.value.nameAsWritten),
    description: str(f.value.description),
    optional: f.value.optional === true,
    quote: f.quote,
    url: f.url,
    pdfPage: f.pdfPage,
    fetchedAt: f.fetchedAt,
  };
}

export function buildUniversityDocuments(
  run: { finishedAt: Date | null; model: string } | null,
  facts: StoredFact[],
): UniversityDocuments {
  const byKind = new Map<string, DocumentSource[]>();
  const extras = new Map<string, { name: string; sources: DocumentSource[] }>();
  let admissionsContact: AdmissionsContact | null = null;

  for (const f of facts) {
    if (f.topic === 'admissions_contact' && !admissionsContact) {
      if (!isRecord(f.value) || !str(f.value.email)) continue;
      admissionsContact = {
        email: str(f.value.email),
        office: str(f.value.officeAsWritten) || null,
        quote: f.quote,
        url: f.url,
        fetchedAt: f.fetchedAt,
      };
      continue;
    }
    if (f.topic !== 'document') continue;
    const source = sourceOf(f);
    if (!source || !isRecord(f.value)) continue;
    const kind = str(f.value.kind);
    if ((STANDARD_ITEMS as readonly string[]).includes(kind)) {
      byKind.set(kind, [...(byKind.get(kind) ?? []), source]);
    } else {
      // `other` items (and any kind we do not know): grouped by the name the page gives.
      const name = source.nameAsWritten.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const entry = extras.get(key) ?? { name, sources: [] };
      entry.sources.push(source);
      extras.set(key, entry);
    }
  }

  return {
    readAt: run?.finishedAt ?? null,
    model: run?.model ?? null,
    items: STANDARD_ITEMS.map((kind) => {
      const sources = byKind.get(kind) ?? [];
      return { kind, name: null, status: statusOf(sources), sources };
    }),
    extras: [...extras.values()].map((e) => ({
      kind: 'other' as const,
      name: e.name,
      status: statusOf(e.sources),
      sources: e.sources,
    })),
    admissionsContact,
  };
}
