// The names the matching engine knows for a field of study (copied from app/api/src/programs/taxonomy.ts
// and app/api/src/profile/profile.rules.ts). The worker is a separate package, so it keeps a copy;
// taxonomy.spec.ts fails if the copy drifts from the api's lists.

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

export const CS_SPECIALTIES = [
  'Artificial Intelligence',
  'Data Science',
  'Software Engineering',
  'Computer Science (core)',
  'Computer Engineering and Systems',
  'Applied Informatics',
  'Information Systems and Management',
  'Cybersecurity',
] as const;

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

// Every name an `acceptedFields` entry may have.
export const FIELD_NAMES: readonly string[] = [
  ...CS_SPECIALTIES,
  ...ENGINEERING_AREAS,
];
