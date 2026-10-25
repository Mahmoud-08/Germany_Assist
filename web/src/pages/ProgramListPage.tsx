import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  getPrograms,
  type ProgramFilters as Filters,
  type ProgramsPage,
} from '../api/client';
import { Pagination } from '../components/Pagination';
import { ProgramCard } from '../components/ProgramCard';
import { ProgramFilters } from '../components/ProgramFilters';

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
    field: searchParams.get('field') ?? undefined,
    language: searchParams.get('language') ?? undefined,
    intake: searchParams.get('intake') ?? undefined,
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

  function setParam(name: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== 'page') next.delete('page'); // a new filter starts at page 1
    setSearchParams(next);
  }

  return (
    <main>
      <h1>Master&apos;s programs in Germany</h1>
      <ProgramFilters
        filters={filters}
        onChange={setParam}
        onClear={() => setSearchParams({})}
      />

      <p aria-live="polite" className="count">
        {loading
          ? 'Loading…'
          : result?.page && `${result.page.meta.total} programs`}
      </p>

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
          <ul className="grid">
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
