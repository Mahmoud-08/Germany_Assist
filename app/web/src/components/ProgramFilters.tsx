import type { FilterOption, FilterOptions, ProgramFilters as Filters } from '../api/client';
import { INTAKE_OPTIONS, KIND_OPTIONS, LANGUAGE_OPTIONS, TUITION_OPTIONS } from './filterOptions';

interface Props {
  filters: Filters;
  // null while the options load, or if loading them failed: the pills still work, without counts.
  options: FilterOptions | null;
  onSet: (name: string, value: string) => void;
  onToggle: (name: string, value: string) => void;
}

const countOf = (list: FilterOption[] | undefined, value: string) =>
  list?.find((o) => o.value === value)?.count;

// GM-69: every filter as pill toggles. The same panel sits in the desktop sidebar and in the
// mobile sheet. A pill is a button with aria-pressed, so a keyboard reaches it with Tab and
// switches it with Enter or Space, and a screen reader says "pressed".
export function ProgramFilters({ filters, options, onSet, onToggle }: Props) {
  const category = options?.categories.find((c) => c.value === filters.category);
  // One choice per group: pressing the chosen pill again removes it.
  const pick = (name: string, current: string | undefined, value: string) =>
    onSet(name, current === value ? '' : value);

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="filter-group">
        <legend>University type</legend>
        {KIND_OPTIONS.map((k) => {
          const count = countOf(options?.kinds, k.value);
          // A group with no program (Dual, today) stays visible: the student learns it is empty.
          return (
            <button
              key={k.value}
              type="button"
              className="pill-row"
              aria-pressed={filters.kind?.includes(k.value) ?? false}
              onClick={() => onToggle('kind', k.value)}
            >
              <span className="flex w-full items-baseline justify-between gap-2">
                <span>{k.label}</span>
                <span className="count">{count ?? (options ? 0 : '')}</span>
              </span>
              <span className="hint">{k.hint}</span>
            </button>
          );
        })}
      </fieldset>

      <fieldset className="filter-group">
        <legend>Start semester</legend>
        <div className="pills">
          {INTAKE_OPTIONS.map((i) => (
            <button
              key={i.value}
              type="button"
              className="pill"
              aria-pressed={filters.intake === i.value}
              onClick={() => pick('intake', filters.intake, i.value)}
            >
              {i.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="filter-group">
        <legend>Tuition per semester</legend>
        <div className="pills">
          {TUITION_OPTIONS.map((t) => (
            <button
              key={t.value}
              type="button"
              className="pill"
              aria-pressed={filters.tuition === t.value}
              onClick={() => pick('tuition', filters.tuition, t.value)}
            >
              {t.label} <span className="count">{countOf(options?.tuition, t.value)}</span>
            </button>
          ))}
        </div>
        <p className="text-body-sm text-on-surface-variant">
          For applicants from outside the EU (Egypt), DAAD&rsquo;s buckets.
          {options &&
            ` ${options.tuitionUnknown} programs don’t state it; they stay in the list, marked.`}
        </p>
      </fieldset>

      <fieldset className="filter-group">
        <legend>Teaching language</legend>
        <div className="pills">
          {LANGUAGE_OPTIONS.map((l) => (
            <button
              key={l.value}
              type="button"
              className="pill"
              aria-pressed={filters.language === l.value}
              onClick={() => pick('language', filters.language, l.value)}
            >
              {l.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="filter-group">
        <legend>Field</legend>
        <div className="pills">
          {options?.categories.map((c) => (
            <button
              key={c.value}
              type="button"
              className="pill"
              aria-pressed={filters.category === c.value}
              onClick={() => pick('category', filters.category, c.value)}
            >
              {c.value} <span className="count">{c.count}</span>
            </button>
          ))}
        </div>
        {/* Level 2 of the topic tree: only once a field is picked. Several mean any of them. */}
        {category && (
          <div className="pills mt-2" aria-label="Specialty">
            {category.specialties.map((s) => (
              <button
                key={s.value}
                type="button"
                className="pill"
                aria-pressed={filters.specialty?.includes(s.value) ?? false}
                onClick={() => onToggle('specialty', s.value)}
              >
                {s.value} <span className="count">{s.count}</span>
              </button>
            ))}
          </div>
        )}
      </fieldset>
    </div>
  );
}
