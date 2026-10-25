import type { ProgramFilters as Filters } from '../api/client';

// Fixed lists for now, same idea as LANGUAGES in the API. Extend when the data does.
const FIELDS = ['Computer Science'];
const LANGUAGES = ['English', 'German'];
const INTAKES = [
  { value: 'winter', label: 'Winter' },
  { value: 'summer', label: 'Summer' },
];

interface Props {
  filters: Filters;
  onChange: (key: 'field' | 'language' | 'intake', value: string) => void;
  onClear: () => void;
}

export function ProgramFilters({ filters, onChange, onClear }: Props) {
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
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label>
        Intake
        <select
          value={filters.intake ?? ''}
          onChange={(e) => onChange('intake', e.target.value)}
        >
          <option value="">All</option>
          {INTAKES.map((i) => (
            <option key={i.value} value={i.value}>
              {i.label}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={onClear}>
        Clear filters
      </button>
    </form>
  );
}
