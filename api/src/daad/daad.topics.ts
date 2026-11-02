// Which category, specialties and institution type a DAAD program has (GM-28b). The detail pages do
// not say, so the pull asks DAAD's own filters (`pull-daad.ts --tags`, saved as tags.json) and this
// file turns the answers into our topic tree with the existing `deriveTopics`. Plain code.
import {
  CATEGORY_CS,
  CATEGORY_ENGINEERING,
  deriveTopics,
  ENGINEERING_AREAS,
} from '../programs/taxonomy';

// The shape of tags.json: filter name -> ids of the Master's programs DAAD puts under it.
export interface DaadTags {
  areas: Record<string, number[]>;
  csSubjects: Record<string, number[]>;
  institutionTypes: Record<string, number[]>;
}

interface IdTags {
  areas: string[];
  csSubjects: string[];
  institutionType: string | null;
}
export type TagIndex = Map<number, IdTags>;

// One lookup per id, instead of scanning the lists for every program.
export function buildTagIndex(tags: DaadTags): TagIndex {
  const index: TagIndex = new Map();
  const at = (id: number) => {
    let entry = index.get(id);
    if (!entry) {
      entry = { areas: [], csSubjects: [], institutionType: null };
      index.set(id, entry);
    }
    return entry;
  };
  for (const [name, ids] of Object.entries(tags.areas))
    for (const id of ids) at(id).areas.push(name);
  for (const [name, ids] of Object.entries(tags.csSubjects))
    for (const id of ids) at(id).csSubjects.push(name);
  for (const [name, ids] of Object.entries(tags.institutionTypes))
    for (const id of ids) at(id).institutionType = name;
  return index;
}

export type UniversityTypeValue =
  'university' | 'applied_sciences' | 'research_institute' | 'unknown';

// DAAD's four types. Universities of fine arts are a type of their own on DAAD; we have no value
// for it, and calling one a plain "university" would claim more than DAAD says.
const TYPE_MAP: Record<string, UniversityTypeValue> = {
  university: 'university',
  applied_sciences: 'applied_sciences',
  research_institute: 'research_institute',
};

export interface ProgramTopics {
  category: string | null;
  specialties: string[];
  subjectGroup: string | null;
  areaOfStudy: string | null;
  subjects: string[];
  universityType: UniversityTypeValue;
  // Things we could not place in the topic tree, for the import report.
  unmapped: string[];
}

const CS_GROUP = 'Mathematics, Natural Sciences';
const ENGINEERING_GROUP = 'Engineering Sciences';

export function topicsFor(input: {
  id: number;
  name: string;
  // DAAD's main subject for the program (the list's `subject`), only used to decide a program that
  // is in both Computer Science and Engineering.
  mainSubject?: string;
  tags: TagIndex;
  // One of the CS-like programs filed under other DAAD subjects (EXTRA_IDS in pull-daad.ts).
  isExtra: boolean;
}): ProgramTopics {
  const entry = input.tags.get(input.id);
  const universityType = TYPE_MAP[entry?.institutionType ?? ''] ?? 'unknown';
  const unmapped: string[] = [];

  const csSubjects = entry?.csSubjects ?? [];
  const engineeringAreas = (entry?.areas ?? [])
    .filter((a) => (ENGINEERING_AREAS as readonly string[]).includes(a))
    .sort();
  const inCs =
    (entry?.areas ?? []).includes('Computer Science') || input.isExtra;

  // Specialties from each side that applies. deriveTopics is the one place that knows the rules.
  const specialties = new Set<string>();
  if (inCs) {
    const cs = deriveTopics({
      name: input.name,
      subjectGroup: CS_GROUP,
      areaOfStudy: 'Computer Science',
      subjects: csSubjects,
    });
    cs.specialties.forEach((s) => specialties.add(s));
    unmapped.push(...cs.unmapped);
  }
  for (const area of engineeringAreas) {
    const eng = deriveTopics({
      name: input.name,
      subjectGroup: ENGINEERING_GROUP,
      areaOfStudy: area,
    });
    eng.specialties.forEach((s) => specialties.add(s));
    unmapped.push(...eng.unmapped);
  }

  if (!inCs && engineeringAreas.length === 0) {
    return {
      category: null,
      specialties: [],
      subjectGroup: null,
      areaOfStudy: null,
      subjects: [],
      universityType,
      unmapped: [`${input.name}: no area of study in the tags`],
    };
  }

  // One category per program. In both: the program's main subject decides (a CS subject = CS).
  const category =
    inCs && engineeringAreas.length > 0
      ? csSubjects.includes(input.mainSubject ?? '')
        ? CATEGORY_CS
        : CATEGORY_ENGINEERING
      : inCs
        ? CATEGORY_CS
        : CATEGORY_ENGINEERING;

  const subjects = [
    ...new Set([
      ...csSubjects,
      ...(input.mainSubject ? [input.mainSubject] : []),
    ]),
  ];
  return {
    category,
    specialties: [...specialties].sort(),
    // Extras are filed by DAAD under other subjects, so they have no group or area of their own.
    subjectGroup: input.isExtra
      ? null
      : category === CATEGORY_CS
        ? CS_GROUP
        : ENGINEERING_GROUP,
    areaOfStudy: input.isExtra
      ? null
      : category === CATEGORY_CS
        ? 'Computer Science'
        : (engineeringAreas[0] ?? null),
    subjects,
    universityType,
    unmapped,
  };
}
