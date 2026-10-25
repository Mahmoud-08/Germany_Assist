// Labels for the filter values the API accepts. Shared by the controls and the chips,
// so a value is never named two different ways.
export const LANGUAGE_OPTIONS = [
  { value: 'english_only', label: 'English only' },
  { value: 'german_only', label: 'German only' },
  { value: 'both', label: 'German & English' },
];

// "Beginning" in the UI: the semester a program starts in.
export const INTAKE_OPTIONS = [
  { value: 'winter', label: 'Winter semester' },
  { value: 'summer', label: 'Summer semester' },
];

// Institution type values as the API stores them.
export const TYPE_LABEL: Record<string, string> = {
  university: 'University',
  applied_sciences: 'University of applied sciences',
  research_institute: 'Research institute',
  unknown: 'Type unknown',
};
