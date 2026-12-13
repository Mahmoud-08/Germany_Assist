import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  postMatching,
  ValidationError,
  type Eligibility,
  type MatchResponse,
  type Profile,
} from '../api/client';
import { MatchReasons } from '../components/MatchReasons';
import { ProgramCard } from '../components/ProgramCard';
import { ProgramChecks } from '../components/ProgramChecks';
import { PageHeader } from '../components/ui/PageHeader';
import { FIT_LABEL, MATCH_GROUPS } from '../labels';
import {
  moreLabel,
  NO_MORE,
  remaining,
  visibleItems,
  type MorePages,
} from '../lib/matchPages';
import { openItemsLine } from '../lib/matches';
import { loadProfile, useProfile } from '../lib/profile';

// The answer for ONE request. `key` says which request it belongs to (same idea as the other pages).
interface Result {
  key: string;
  matches?: MatchResponse;
  error?: string;
  // The API refused the saved profile (400): it is incomplete or no longer valid.
  profileProblem?: string[];
}

export function MatchesPage() {
  // The profile comes from the account (GM-42): wait until it is loaded before saying anything
  // about it, or "you have not filled it in" would flash up for a moment.
  const { status, profile, error: profileError } = useProfile();
  const ready = status === 'ready';
  const hasProfile = ready && Object.keys(profile).length > 0;

  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // Any change to the profile (or Retry) makes a new request key, so the results follow the profile.
  const key = `${JSON.stringify(profile)}|${attempt}`;

  useEffect(() => {
    if (!hasProfile) return; // nothing to match: the page asks for a profile instead
    const controller = new AbortController();
    postMatching(profile, controller.signal)
      .then((matches) => setResult({ key, matches }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ValidationError)
          setResult({
            key,
            profileProblem: Object.values(error.fields).flat(),
          });
        else
          setResult({
            key,
            error: error instanceof Error ? error.message : String(error),
          });
      });
    return () => controller.abort();
    // `profile` is part of `key`; the object changes identity only when the profile changes.
  }, [key, profile, hasProfile]);

  const loading = hasProfile && result?.key !== key;
  const current = hasProfile && !loading ? result : null;

  return (
    <main className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Eligibility · from your profile"
        title="Your matches"
        aside={<Link to="/profile">Edit your profile</Link>}
      />

      {status === 'error' && (
        <div role="alert" className="error">
          <p>Could not load your profile: {profileError}</p>
          <button onClick={loadProfile}>Retry</button>
        </div>
      )}

      {status === 'loading' && <p aria-live="polite">Loading your profile…</p>}

      {ready && !hasProfile && (
        <p>
          We match programs against your profile, and you have not filled it in
          yet. <Link to="/profile">Fill in your profile</Link> to see which
          programs fit you.
        </p>
      )}

      {loading && <p aria-live="polite">Loading…</p>}

      {current?.profileProblem && (
        <div role="alert" className="error">
          <p>
            Your saved profile needs an update before we can match it:{' '}
            {current.profileProblem.join(', ')}.{' '}
            <Link to="/profile">Update your profile</Link>
          </p>
        </div>
      )}

      {current?.error && (
        <div role="alert" className="error">
          <p>Could not load your matches: {current.error}</p>
          <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      )}

      {/* key: a new answer (new profile, Retry) starts with no extra pages loaded */}
      {current?.matches && (
        <MatchesView key={key} matches={current.matches} profile={profile} />
      )}
    </main>
  );
}

function MatchesView({
  matches,
  profile,
}: {
  matches: MatchResponse;
  profile: Profile;
}) {
  // Pages loaded by "Show more", per group, on top of the first page in `matches`.
  const [more, setMore] = useState<Partial<Record<Eligibility, MorePages>>>({});
  // Aborts a page that is still loading when the answer is replaced or the page is left.
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    controller.current = new AbortController();
    return () => controller.current?.abort();
  }, []);

  function loadMore(status: Eligibility) {
    const current = more[status] ?? NO_MORE;
    const signal = controller.current?.signal;
    setMore((m) => ({
      ...m,
      [status]: { ...current, loading: true, error: undefined },
    }));
    postMatching(profile, signal, { status, page: current.page + 1 })
      .then((next) =>
        setMore((m) => ({
          ...m,
          [status]: {
            items: [...current.items, ...next.groups[status]],
            page: current.page + 1,
            loading: false,
          },
        })),
      )
      .catch((error: unknown) => {
        if (signal?.aborted) return;
        setMore((m) => ({
          ...m,
          [status]: {
            ...current,
            loading: false,
            error: error instanceof Error ? error.message : String(error),
          },
        }));
      });
  }

  return (
    <>
      <p className="card-meta">
        These results come from the requirements we have on record, each with
        its source. Only the university decides who is admitted, and your
        converted grade follows a common formula that universities may apply
        differently. Anything a program does not state shows as &quot;Not known
        yet&quot;, never as a guess.
      </p>

      {matches.hiddenByPreferences > 0 && (
        <p className="note" role="status">
          {matches.hiddenByPreferences}{' '}
          {matches.hiddenByPreferences === 1 ? 'program is' : 'programs are'}{' '}
          hidden by your preferences (intake or language of instruction).{' '}
          <Link to="/profile">Change your preferences</Link>
        </p>
      )}

      {MATCH_GROUPS.map(({ status, title, meaning, empty }) => {
        const total = matches.totals[status];
        const items = visibleItems(matches.groups[status], more[status]);
        const left = remaining(total, items.length);
        return (
          <section key={status} className="flex flex-col gap-3">
            <h2 className="text-headline-md">
              {title} <span className="font-mono text-mono-md text-on-surface-variant">({total})</span>
            </h2>
            <p className="card-meta">{meaning}</p>
            {status === 'partially_eligible' && matches.onlyOnYou > 0 && (
              <p className="note">
                {matches.onlyOnYou}{' '}
                {matches.onlyOnYou === 1 ? 'program only waits' : 'programs only wait'}{' '}
                for your answers. Fill in your profile and{' '}
                {matches.onlyOnYou === 1 ? 'it' : 'they'} could become Eligible.
              </p>
            )}
            {total === 0 ? (
              <p>{empty}</p>
            ) : (
              <>
                <p className="card-meta" role="status">
                  Showing {items.length} of {total}
                </p>
                {/* One card per row: the reasons are long. */}
                <ul className="flex flex-col gap-6">
                {items.map((item) => (
                  <ProgramCard
                    key={item.program.id}
                    program={item.program}
                    titleLevel={3}
                  >
                    <p className="card-meta">{FIT_LABEL[item.fieldFit]}</p>
                    {openItemsLine(item.openItems) && (
                      <p className="card-meta">
                        Still open: {openItemsLine(item.openItems)}
                      </p>
                    )}
                    <MatchReasons reasons={item.reasons} />
                    <ProgramChecks
                      compact
                      requirements={item.requirementsCheck}
                      steps={item.stepsCheck}
                      openQuestions={item.openQuestions}
                    />
                  </ProgramCard>
                ))}
                </ul>
                {left > 0 && (
                  <div className="flex flex-col items-start gap-2">
                    <button
                      disabled={more[status]?.loading}
                      onClick={() => loadMore(status)}
                    >
                      {more[status]?.loading
                        ? 'Loading…'
                        : more[status]?.error
                          ? 'Retry'
                          : moreLabel(left, matches.limit)}
                    </button>
                    {more[status]?.error && (
                      <p role="alert" className="error">
                        Could not load more programs: {more[status]?.error}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        );
      })}
    </>
  );
}
