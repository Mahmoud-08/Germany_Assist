import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  getFilterOptions,
  getPrograms,
  type FilterOptions,
  type ProgramFilters as Filters,
  type ProgramsPage,
} from '../api/client';
import { ActiveFilters } from '../components/ActiveFilters';
import { Pagination } from '../components/Pagination';
import { ProgramCard } from '../components/ProgramCard';
import { ProgramFilters } from '../components/ProgramFilters';
import { PageHeader } from '../components/ui/PageHeader';

// The answer for ONE request. `key` says which request it belongs to, so we can tell
// "still waiting for the current request" from "this is the answer we asked for".
interface Result {
  key: string;
  page?: ProgramsPage;
  error?: string;
}

export function ProgramListPage() {
  // The URL is the single source of truth for filters and page.
  const [searchParams, setSearchParams] = useSearchParams();
  const filters: Filters = {
    category: searchParams.get('category') ?? undefined,
    specialty: searchParams.getAll('specialty'),
    language: searchParams.get('language') ?? undefined,
    intake: searchParams.get('intake') ?? undefined,
    type: searchParams.get('type') ?? undefined,
    q: searchParams.get('q') ?? undefined,
    page: Number(searchParams.get('page')) || 1,
  };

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

  // The dropdown options (with counts) come from the API, once. If this fails the page
  // still works: the controls that need the options are just empty.
  const [options, setOptions] = useState<FilterOptions | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getFilterOptions(controller.signal)
      .then(setOptions)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  // Single-value parameters (category, language, intake, type, q, page): set it, or remove
  // it when empty.
  function setParam(name: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== 'page') next.delete('page'); // a new filter starts at page 1
    // Specialties belong to one category, so a new category starts with none selected.
    if (name === 'category') next.delete('specialty');
    setSearchParams(next);
  }

  // Repeatable parameters (specialty): add or remove just this one value.
  function toggleParam(name: string, value: string) {
    const next = new URLSearchParams(searchParams);
    const current = next.getAll(name);
    next.delete(name);
    const updated = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    for (const v of updated) next.append(name, v);
    next.delete('page');
    setSearchParams(next);
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        eyebrow="DAAD-listed · CS & Engineering"
        title="Find your Master's program"
        aside={
          <p aria-live="polite" className="font-mono text-mono-md text-on-surface-variant tabular-nums">
            {loading
              ? 'Loading…'
              : result?.page && `${result.page.meta.total} programs`}
          </p>
        }
      />

      <section
        aria-label="Program filters"
        className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-low p-6"
      >
        {/* key: when the search text changes in the URL (a chip was removed), start the box fresh */}
        <ProgramFilters
          key={filters.q ?? ''}
          filters={filters}
          options={options}
          onSet={setParam}
          onToggle={toggleParam}
          onClear={() => setSearchParams({})}
        />
        <ActiveFilters filters={filters} onSet={setParam} onToggle={toggleParam} />
      </section>

      {!loading && result?.error && (
        <div role="alert" className="error">
          <p>Could not load programs: {result.error}</p>
          <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      )}

      {!loading && result?.page && result.page.data.length === 0 && (
        <p>
          No programs match these filters.{' '}
          <button onClick={() => setSearchParams({})}>Clear filters</button>
        </p>
      )}

      {!loading && result?.page && result.page.data.length > 0 && (
        <>
          <ul className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
            {result.page.data.map((p) => (
              <ProgramCard key={p.id} program={p} />
            ))}
          </ul>
          <Pagination
            page={result.page.meta.page}
            totalPages={result.page.meta.totalPages}
            onPageChange={(p) => setParam('page', String(p))}
          />
        </>
      )}
    </main>
  );
}
