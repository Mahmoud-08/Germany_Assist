// Labels for the filter values the API accepts. Shared by the controls and the chips,
// so a value is never named two different ways.
export const LANGUAGE_OPTIONS = [
  { value: 'english_only', label: 'English only' },
  { value: 'german_only', label: 'German only' },
  { value: 'both', label: 'German & English' },
];

// "Beginning" in the UI: the semester a program starts in. "Winter" also lists programs that
// start in both (they can start in winter); "Both" only those that offer both (GM-69).
export const INTAKE_OPTIONS = [
  { value: 'winter', label: 'Winter semester' },
  { value: 'summer', label: 'Summer semester' },
  { value: 'both', label: 'Both semesters' },
];

// Institution type values as the API stores them (DAAD's own type).
export const TYPE_LABEL: Record<string, string> = {
  university: 'University',
  applied_sciences: 'University of applied sciences',
  research_institute: 'Research institute',
  unknown: 'Type unknown',
};

// GM-69: the groups students know, each with what it means for them. DAAD gives university or
// applied sciences; the rest comes from the university's name (api: institution-kind.ts).
export const KIND_OPTIONS = [
  {
    value: 'research_university',
    label: 'Research university',
    hint: 'Universität: theory, maths, research',
  },
  {
    value: 'technical_university',
    label: 'Technical university',
    hint: 'Technische Universität, TU: the same, with an engineering focus',
  },
  {
    value: 'applied_sciences',
    label: 'University of Applied Sciences',
    hint: 'Fachhochschule (FH), HAW, Hochschule: practice, projects, industry',
  },
  {
    value: 'technische_hochschule',
    label: 'Technische Hochschule, TH',
    hint: 'Universities of applied sciences that renamed themselves',
  },
  {
    value: 'dual',
    label: 'Dual',
    hint: 'Duale Hochschule, DHBW: study plus company work; mostly bachelor’s, so expect few or none',
  },
  {
    value: 'unknown',
    label: 'Type not known',
    hint: 'No rule knows the name yet; never guessed',
  },
];

// GM-69: DAAD's own tuition buckets (its search form, 2026-12-16), for applicants from outside
// the EU. "Up to" includes programs with no tuition.
export const TUITION_OPTIONS = [
  { value: 'none', label: 'No fees' },
  { value: 'max500', label: 'Up to 500 EUR' },
  { value: 'max5000', label: 'Up to 5,000 EUR' },
  { value: 'max10000', label: 'Up to 10,000 EUR' },
];

export const labelOf = (options: { value: string; label: string }[], value: string) =>
  options.find((o) => o.value === value)?.label ?? value;
