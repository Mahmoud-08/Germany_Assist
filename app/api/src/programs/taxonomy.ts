// Our own two-level topic tree: category -> specialty. DAAD has three levels (subject group,
// area of study, subject), which is confusing for students, so we derive two simpler ones
// from DAAD's fields. DAAD's own fields stay stored untouched as the source facts.
// Plain deterministic code, no AI. Used by the seed; the API only reads the stored columns.

export const CATEGORY_CS = 'Computer Science';
export const CATEGORY_ENGINEERING = 'Engineering';
export const SPECIALTY_OTHER = 'Other';

// DAAD subject (the third level, under area "Computer Science") -> our specialty.
// Read from the saved DAAD search page on 2026-10-25. Needs the owner's review.
const CS_SUBJECT_TO_SPECIALTY: Record<string, string> = {
  'Artificial Intelligence': 'Artificial Intelligence',
  'Data Science': 'Data Science',
  'Software Engineering': 'Software Engineering',
  'Practical Computer Science': 'Software Engineering',
  'Computer Science': 'Computer Science (core)',
  'Theoretical Computer Science': 'Computer Science (core)',
  'Applied Computer Science': 'Computer Science (core)',
  'Computer Engineering': 'Computer Engineering and Systems',
  'Engineering Informatics': 'Computer Engineering and Systems',
  Bioinformatics: 'Applied Informatics',
  'Medical Informatics': 'Applied Informatics',
  Geoinformatics: 'Applied Informatics',
  'Media Informatics': 'Applied Informatics',
  'Information Systems and Management': 'Information Systems and Management',
};

// DAAD has no "cybersecurity" subject, so it comes from the program name instead.
// Each rule: if the name matches, the program also gets that specialty.
const NAME_RULES: Array<{ pattern: RegExp; specialty: string }> = [
  {
    pattern: /artificial intelligence|\bAI\b/i,
    specialty: 'Artificial Intelligence',
  },
  { pattern: /data science/i, specialty: 'Data Science' },
  { pattern: /software/i, specialty: 'Software Engineering' },
  { pattern: /security|cyber/i, specialty: 'Cybersecurity' },
];

// Every CS specialty a program can get (from the subject map and the name rules). The profile
// form offers the same names as the student's field of study, so both sides speak one language.
export const CS_SPECIALTIES = [
  ...new Set([
    ...Object.values(CS_SUBJECT_TO_SPECIALTY),
    ...NAME_RULES.map((r) => r.specialty),
  ]),
];

// The 24 DAAD areas under subject group "Engineering Sciences" (saved page, 2026-10-25).
// For engineering the specialty is the area itself.
export const ENGINEERING_AREAS = [
  'Aerospace Engineering',
  'Architecture',
  'Bioengineering',
  'Building Services and Supply Engineering',
  'Chemical Engineering, Process Technology',
  'Civil Engineering',
  'Electrical Engineering',
  'Engineering Physics',
  'Engineering and Management',
  'Environmental Protection and Disposal Technology',
  'Food Technology',
  'Materials Science and Engineering',
  'Mechanical Engineering',
  'Mechatronics, Systems Engineering',
  'Mining',
  'Optical Technologies',
  'Power Engineering',
  'Printing Technology, Media Technology',
  'Safety, Disaster Prevention / Management and Relief',
  'Ship Engineering, Nautics',
  'Spatial Planning',
  'Surveying, Geodesy',
  'Technical Health Systems',
  'Vehicle and Traffic Engineering',
] as const;

export interface TopicInput {
  name: string;
  subjectGroup?: string | null;
  areaOfStudy?: string | null;
  subjects?: string[];
}

export interface Topics {
  category: string | null;
  specialties: string[];
  // Things we could not place, so the seed can print them instead of dropping them silently.
  unmapped: string[];
}

export function deriveTopics(input: TopicInput): Topics {
  const subjects = input.subjects ?? [];
  const unmapped: string[] = [];
  const specialties = new Set<string>();

  if (input.areaOfStudy === 'Computer Science') {
    for (const subject of subjects) {
      const specialty = CS_SUBJECT_TO_SPECIALTY[subject];
      if (specialty) specialties.add(specialty);
      else unmapped.push(subject);
    }
    for (const rule of NAME_RULES) {
      if (rule.pattern.test(input.name)) specialties.add(rule.specialty);
    }
    if (specialties.size === 0) specialties.add(SPECIALTY_OTHER);
    return {
      category: CATEGORY_CS,
      specialties: [...specialties].sort(),
      unmapped,
    };
  }

  if (input.subjectGroup === 'Engineering Sciences') {
    const area = input.areaOfStudy ?? '';
    if ((ENGINEERING_AREAS as readonly string[]).includes(area)) {
      specialties.add(area);
    } else {
      unmapped.push(area || '(no area of study)');
      specialties.add(SPECIALTY_OTHER);
    }
    // A security or AI program inside engineering is still findable by those words.
    for (const rule of NAME_RULES) {
      if (rule.pattern.test(input.name)) specialties.add(rule.specialty);
    }
    return {
      category: CATEGORY_ENGINEERING,
      specialties: [...specialties].sort(),
      unmapped,
    };
  }

  // Outside v1 scope (CS and engineering): no category, so no topic filter matches it.
  return {
    category: null,
    specialties: [],
    unmapped: [input.areaOfStudy ?? input.name],
  };
}
