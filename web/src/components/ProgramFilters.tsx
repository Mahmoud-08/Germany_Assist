import type { ProgramFilters as Filters } from '../api/client';
import { INTAKE_OPTIONS, LANGUAGE_OPTIONS } from './filterOptions';

// Fixed list for now. A later step fills it (as a category/specialty tree) from the API.
const FIELDS = ['Computer Science'];

interface Props {
  filters: Filters;
  onChange: (key: 'field' | 'language', value: string) => void;
  onToggleIntake: (value: string) => void;
  onClear: () => void;
}

export function ProgramFilters({
  filters,
  onChange,
  onToggleIntake,
  onClear,
}: Props) {
  return (
    <form className="filters" onSubmit={(e) => e.preventDefault()}>
      <label>
        Field
        <select
          value={filters.field ?? ''}
          onChange={(e) => onChange('field', e.target.value)}
        >
          <option value="">All</option>
          {FIELDS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>
      <label>
        Language
        <select
          value={filters.language ?? ''}
          onChange={(e) => onChange('language', e.target.value)}
        >
          <option value="">All</option>
          {LANGUAGE_OPTIONS.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Intake</legend>
        {INTAKE_OPTIONS.map((i) => (
          <label key={i.value} className="check">
            <input
              type="checkbox"
              checked={filters.intake?.includes(i.value) ?? false}
              onChange={() => onToggleIntake(i.value)}
            />
            {i.label}
          </label>
        ))}
      </fieldset>
      <button type="button" onClick={onClear}>
        Clear filters
      </button>
    </form>
  );
}
