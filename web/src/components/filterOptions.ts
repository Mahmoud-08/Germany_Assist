// Labels for the filter values the API accepts. Shared by the controls and the chips,
// so a value is never named two different ways.
export const LANGUAGE_OPTIONS = [
  { value: 'english_only', label: 'English only' },
  { value: 'german_only', label: 'German only' },
  { value: 'both', label: 'German & English' },
];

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

export const SORT_OPTIONS = [
  { value: 'name', label: 'Program name' },
  { value: 'university', label: 'University' },
];

// Everything the user can filter by except the page. Used to know which URL parameters
// are "filters" (so changing one resets the page).
export const SINGLE_KEYS = ['category', 'language', 'type', 'q', 'sort'] as const;
export const MULTI_KEYS = ['specialty', 'intake'] as const;
