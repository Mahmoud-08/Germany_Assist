import { SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  getFilterOptions,
  getPrograms,
  type FilterOptions,
  type ProgramsPage,
} from '../api/client';
import { ActiveFilters } from '../components/ActiveFilters';
import { FilterSheet } from '../components/FilterSheet';
import { Pagination } from '../components/Pagination';
import { ProgramCard } from '../components/ProgramCard';
import { ProgramFilters } from '../components/ProgramFilters';
import { SearchBox } from '../components/SearchBox';
import { PageHeader } from '../components/ui/PageHeader';
import {
  activeChips,
  activeFilterCount,
  filtersFromParams,
  unknownNotes,
  type Chip,
} from '../lib/programFilters';

// The answer for ONE request. `key` says which request it belongs to, so we can tell
// "still waiting for the current request" from "this is the answer we asked for".
interface Result {
  key: string;
  page?: ProgramsPage;
  error?: string;
}

export function ProgramListPage() {
  // The URL is the single source of truth for filters and page, so a link can be shared.
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = filtersFromParams(searchParams);
  const chips = activeChips(filters);

  // Bumping `attempt` re-runs the effect, which is how the Retry button works.
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${searchParams}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getPrograms(filters, controller.signal)
      .then((page) => setResult({ key, page }))
      .catch((error: unknown) => {
        // An aborted request is not a failure: a newer request replaced it.
        if (controller.signal.aborted) return;
        setResult({
          key,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    // If the filters change (or the page closes) before the answer arrives, cancel it,
    // so a slow old answer can never overwrite a newer one.
    return () => controller.abort();
    // `filters` is rebuilt every render from the URL; `key` already captures it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const loading = result?.key !== key;
  const page = !loading ? result?.page : undefined;

  // The pill options (with counts) come from the API, once. If this fails the page
  // still works: the pills just have no counts.
  const [options, setOptions] = useState<FilterOptions | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getFilterOptions(controller.signal)
      .then(setOptions)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const [sheetOpen, setSheetOpen] = useState(false);

  // Single-value parameters: set it, or remove it when empty. `replace` (the live search) changes
  // the URL without a new history entry, so Back does not step through every typed letter.
  const setParam = useCallback(
    (name: string, value: string, replace = false) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set(name, value);
          else next.delete(name);
          if (name !== 'page') next.delete('page'); // a new filter starts at page 1
          // Specialties belong to one field, so a new field starts with none selected.
          if (name === 'category') next.delete('specialty');
          return next;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  // Repeatable parameters (specialty, kind): add or remove just this one value.
  const toggleParam = useCallback(
    (name: string, value: string) => {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        const values = next.getAll(name);
        next.delete(name);
        const updated = values.includes(value)
          ? values.filter((v) => v !== value)
          : [...values, value];
        for (const v of updated) next.append(name, v);
        next.delete('page');
        return next;
      });
    },
    [setSearchParams],
  );

  const onSearch = useCallback((text: string) => setParam('q', text, true), [setParam]);

  function removeChip(chip: Chip) {
    if (chip.param === 'specialty' || chip.param === 'kind') toggleParam(chip.param, chip.value);
    else setParam(chip.param, '');
  }

  function clearAll() {
    setSearchParams({});
  }

  const filterCount = activeFilterCount(filters);
  const panel = (
    <ProgramFilters filters={filters} options={options} onSet={setParam} onToggle={toggleParam} />
  );

  return (
    <main className="flex flex-col gap-6 pb-20 lg:pb-0">
      <PageHeader
        eyebrow="DAAD-listed · CS & Engineering"
        title="Find your Master's program"
        aside={
          <p
            aria-live="polite"
            className="font-mono text-mono-md text-on-surface-variant tabular-nums"
          >
            {loading ? 'Loading…' : page && `${page.meta.total} programs`}
          </p>
        }
      />

      <SearchBox value={filters.q ?? ''} onSearch={onSearch} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        {/* Desktop: the filters stay in view while the list scrolls. 61px = the app header. */}
        <aside
          aria-label="Program filters"
          className="sticky top-[77px] hidden max-h-[calc(100svh-93px)] overflow-y-auto rounded-lg border border-outline-variant bg-surface-low p-5 lg:block"
        >
          {panel}
        </aside>

        <section aria-label="Programs" className="flex min-w-0 flex-col gap-4">
          <ActiveFilters chips={chips} onRemove={removeChip} onClearAll={clearAll} />

          {/* Trust over completeness: unknown values are listed, and we say how many. */}
          {page && page.meta.unknown > 0 && (
            <p className="text-body-sm text-on-surface-variant">
              {page.meta.total - page.meta.unknown} match · {page.meta.unknown} shown because a
              filtered value is not known (marked on the card)
            </p>
          )}

          {!loading && result?.error && (
            <div role="alert" className="error">
              <p>Could not load programs: {result.error}</p>
              <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
            </div>
          )}

          {page && page.data.length === 0 && (
            <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-outline-variant p-6">
              <h2 className="text-headline-sm">No programs match</h2>
              <p className="text-body-md text-on-surface-variant">
                Remove one of the filters above, or start over.
              </p>
              <button type="button" onClick={clearAll}>
                Clear all filters
              </button>
            </div>
          )}

          {page && page.data.length > 0 && (
            <>
              <ul className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 lg:grid-cols-1">
                {page.data.map((p) => (
                  <ProgramCard key={p.id} program={p} notes={unknownNotes(p, filters)} />
                ))}
              </ul>
              <Pagination
                page={page.meta.page}
                totalPages={page.meta.totalPages}
                onPageChange={(n) => setParam('page', String(n))}
              />
            </>
          )}
        </section>
      </div>

      {/* Phones and tablets: one button at the bottom opens the filters as a sheet. */}
      <button
        type="button"
        className="fixed bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-full border-ubahn-gold bg-ubahn-gold px-5 text-on-gold shadow-lg lg:hidden"
        onClick={() => setSheetOpen(true)}
        aria-haspopup="dialog"
      >
        <SlidersHorizontal size={16} aria-hidden />
        Filters{filterCount > 0 && ` · ${filterCount}`}
      </button>
      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onClearAll={clearAll}
        total={page ? page.meta.total : null}
      >
        {panel}
      </FilterSheet>
    </main>
  );
}
