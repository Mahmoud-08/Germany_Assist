import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  postMatching,
  ValidationError,
  type MatchResponse,
} from '../api/client';
import { ChecklistLink } from '../components/ChecklistLink';
import { MatchReasons } from '../components/MatchReasons';
import { ProgramCard } from '../components/ProgramCard';
import { ProgramChecks } from '../components/ProgramChecks';
import { FIT_LABEL, MATCH_GROUPS } from '../labels';
import { useProfile } from '../lib/profile';

// The answer for ONE request. `key` says which request it belongs to (same idea as the other pages).
interface Result {
  key: string;
  matches?: MatchResponse;
  error?: string;
  // The API refused the saved profile (400): it is incomplete or no longer valid.
  profileProblem?: string[];
}

export function MatchesPage() {
  const profile = useProfile();
  const hasProfile = Object.keys(profile).length > 0;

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
    <main className="detail">
      <p>
        <Link to="/">← All programs</Link> · <ChecklistLink /> ·{' '}
        <Link to="/profile">Your profile</Link>
      </p>
      <h1>Your matches</h1>

      {!hasProfile && (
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

      {current?.matches && <MatchesView matches={current.matches} />}
    </main>
  );
}

function MatchesView({ matches }: { matches: MatchResponse }) {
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
        const items = matches.groups[status];
        return (
          <section key={status} className="section">
            <h2>
              {title} ({items.length})
            </h2>
            <p className="card-meta">{meaning}</p>
            {items.length === 0 ? (
              <p>{empty}</p>
            ) : (
              <ul className="results">
                {items.map((item) => (
                  <ProgramCard
                    key={item.program.id}
                    program={item.program}
                    titleLevel={3}
                  >
                    <p className="card-meta">{FIT_LABEL[item.fieldFit]}</p>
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
            )}
          </section>
        );
      })}
    </>
  );
}
