import { useState } from 'react';
import type {
  FilterOptions,
  ProgramFilters as Filters,
} from '../api/client';
import {
  INTAKE_OPTIONS,
  LANGUAGE_OPTIONS,
  SORT_OPTIONS,
  TYPE_LABEL,
} from './filterOptions';

interface Props {
  filters: Filters;
  // null while the options load, or if loading them failed: the other filters still work.
  options: FilterOptions | null;
  onSet: (name: string, value: string) => void;
  onToggle: (name: string, value: string) => void;
  onClear: () => void;
}

export function ProgramFilters({
  filters,
  options,
  onSet,
  onToggle,
  onClear,
}: Props) {
  // The search box keeps its own text while typing; the URL only changes on submit.
  const [text, setText] = useState(filters.q ?? '');
  const category = options?.categories.find((c) => c.value === filters.category);

  return (
    <form
      className="filters"
      onSubmit={(e) => {
        e.preventDefault();
        onSet('q', text.trim());
      }}
    >
      <label>
        Search
        <input
          type="search"
          value={text}
          placeholder="Program or university"
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <label>
        Category
        <select
          value={filters.category ?? ''}
          onChange={(e) => onSet('category', e.target.value)}
        >
          <option value="">All</option>
          {options?.categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.value} ({c.count})
            </option>
          ))}
        </select>
      </label>
      <label>
        Language
        <select
          value={filters.language ?? ''}
          onChange={(e) => onSet('language', e.target.value)}
        >
          <option value="">All</option>
          {LANGUAGE_OPTIONS.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Institution
        <select
          value={filters.type ?? ''}
          onChange={(e) => onSet('type', e.target.value)}
        >
          <option value="">All</option>
          {options?.types.map((t) => (
            <option key={t.value} value={t.value}>
              {TYPE_LABEL[t.value] ?? t.value} ({t.count})
            </option>
          ))}
        </select>
      </label>
      <label>
        Sort by
        <select
          value={filters.sort ?? 'name'}
          onChange={(e) => onSet('sort', e.target.value)}
        >
          {SORT_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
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
              onChange={() => onToggle('intake', i.value)}
            />
            {i.label}
          </label>
        ))}
      </fieldset>
      {/* Level 2 of the topic tree: only shown once a category is picked. */}
      {category && (
        <fieldset className="specialties">
          <legend>Specialty</legend>
          {category.specialties.map((s) => (
            <label key={s.value} className="check">
              <input
                type="checkbox"
                checked={filters.specialty?.includes(s.value) ?? false}
                onChange={() => onToggle('specialty', s.value)}
              />
              {s.value} ({s.count})
            </label>
          ))}
        </fieldset>
      )}
      <button
        type="button"
        onClick={() => {
          setText('');
          onClear();
        }}
      >
        Clear filters
      </button>
    </form>
  );
}
