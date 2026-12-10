// Test helper (not a test): one parsed DAAD program with a fee, an English level and a deadline.
// Shared by the diff and guard tests; change a field with `parsedProgram({ ... })`.
import { ParsedProgram } from './daad.parser';

export const parsedProgram = (
  change: Partial<ParsedProgram> = {},
): ParsedProgram => ({
  name: 'Test Program',
  universityName: 'Test University',
  universityCity: 'Testville',
  edition: '2026/2027',
  degreeType: 'Master of Science',
  teachingLanguages: ['English'],
  studyModes: ['full_time'],
  startTerms: ['winter'],
  durationSemesters: 4,
  officialUrl: 'https://example.org/program',
  universityWebsite: 'https://example.org',
  extra: {},
  quote: 'English',
  fees: [
    {
      kind: 'tuition',
      status: 'yes',
      applicantGroup: 'non_eu',
      amount: '1500',
      currency: 'EUR',
      isApproximate: false,
      per: 'semester',
      quote: '1,500 EUR per semester',
    },
  ],
  requirements: [
    {
      type: 'english_level',
      status: 'yes',
      isCheckable: true,
      value: { cefr: 'B2' },
      quote: 'English B2',
    },
  ],
  deadlines: [
    {
      intake: 'winter',
      applicantGroup: 'non_eu',
      closesMonth: 7,
      closesDay: 15,
      applicationRoute: 'uni_assist',
      quote: 'until 15 July',
    },
  ],
  admissionText: null,
  problems: [],
  ...change,
});
