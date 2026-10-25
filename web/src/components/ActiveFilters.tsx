import type { ProgramFilters } from '../api/client';
import { INTAKE_OPTIONS, LANGUAGE_OPTIONS } from './filterOptions';

interface Props {
  filters: ProgramFilters;
  onRemove: (key: 'field' | 'language', value: string) => void;
  onToggleIntake: (value: string) => void;
}

// One removable chip per active filter, so the student sees what is applied and can
// drop a single one without hunting for it in the controls.
export function ActiveFilters({ filters, onRemove, onToggleIntake }: Props) {
  const chips: { key: string; label: string; remove: () => void }[] = [];

  if (filters.field) {
    chips.push({
      key: 'field',
      label: filters.field,
      remove: () => onRemove('field', ''),
    });
  }
  if (filters.language) {
    chips.push({
      key: 'language',
      label:
        LANGUAGE_OPTIONS.find((o) => o.value === filters.language)?.label ??
        filters.language,
      remove: () => onRemove('language', ''),
    });
  }
  for (const intake of filters.intake ?? []) {
    chips.push({
      key: `intake-${intake}`,
      label: INTAKE_OPTIONS.find((o) => o.value === intake)?.label ?? intake,
      remove: () => onToggleIntake(intake),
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
