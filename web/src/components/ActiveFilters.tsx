import type { ProgramFilters } from '../api/client';
import { INTAKE_OPTIONS, LANGUAGE_OPTIONS, TYPE_LABEL } from './filterOptions';

interface Props {
  filters: ProgramFilters;
  onSet: (name: string, value: string) => void;
  onToggle: (name: string, value: string) => void;
}

// One removable chip per active filter, so the student sees what is applied and can
// drop a single one without hunting for it in the controls.
// (Sort is a way of showing the list, not a filter, so it has no chip.)
export function ActiveFilters({ filters, onSet, onToggle }: Props) {
  const chips: { key: string; label: string; remove: () => void }[] = [];

  if (filters.q) {
    chips.push({
      key: 'q',
      label: `"${filters.q}"`,
      remove: () => onSet('q', ''),
    });
  }
  if (filters.category) {
    chips.push({
      key: 'category',
      label: filters.category,
      remove: () => onSet('category', ''),
    });
  }
  for (const specialty of filters.specialty ?? []) {
    chips.push({
      key: `specialty-${specialty}`,
      label: specialty,
      remove: () => onToggle('specialty', specialty),
    });
  }
  if (filters.language) {
    chips.push({
      key: 'language',
      label:
        LANGUAGE_OPTIONS.find((o) => o.value === filters.language)?.label ??
        filters.language,
      remove: () => onSet('language', ''),
    });
  }
  for (const intake of filters.intake ?? []) {
    chips.push({
      key: `intake-${intake}`,
      label: INTAKE_OPTIONS.find((o) => o.value === intake)?.label ?? intake,
      remove: () => onToggle('intake', intake),
    });
  }
  if (filters.type) {
    chips.push({
      key: 'type',
      label: TYPE_LABEL[filters.type] ?? filters.type,
      remove: () => onSet('type', ''),
    });
  }

  if (chips.length === 0) return null;
  return (
    <ul className="chips" aria-label="Active filters">
      {chips.map((chip) => (
        <li key={chip.key}>
          <button type="button" onClick={chip.remove}>
            {chip.label} <span aria-hidden="true">×</span>
            <span className="sr-only"> (remove filter)</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
