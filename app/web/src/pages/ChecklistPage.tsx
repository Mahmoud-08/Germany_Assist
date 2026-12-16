import { TramFront } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  NotFoundError,
  postChecklist,
  type ChecklistResponse,
} from '../api/client';
import { ChecklistDocumentItem } from '../components/ChecklistDocumentItem';
import { ChecklistStepItem } from '../components/ChecklistStepItem';
import { LineBadge } from '../components/ui/LineBadge';
import { groupByPhase } from '../lib/groupByPhase';
import { loadProfile, useProfile } from '../lib/profile';
import { lockedBy, phaseProgress, progressOf } from '../lib/progress-math';
import { useProgress } from '../lib/progress';
import { useShortlist } from '../lib/shortlist';

// The answer for ONE request. `key` says which request it belongs to (same idea as the other pages).
interface Result {
  key: string;
  checklist?: ChecklistResponse;
  error?: string;
  staleShortlist?: boolean;
}

export function ChecklistPage() {
  const shortlist = useShortlist();
  const profileState = useProfile();
  const progress = useProgress();
  const university = profileState.profile.university; // a key from the list, or undefined
  // All three come from the account (GM-42, GM-43): ask the API for the checklist only once they
  // are loaded.
  const ready =
    shortlist.status === 'ready' &&
    profileState.status === 'ready' &&
    progress.status === 'ready';
  const loadFailed =
    shortlist.status === 'error' ||
    profileState.status === 'error' ||
    progress.status === 'error';

  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const programIds = shortlist.ids;
  // Any change to what we send (or Retry) makes a new request key.
  const key = `${programIds.join(',')}|${university ?? ''}|${attempt}`;

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    // Only the university key is sent. Both stamp steps still show for everyone (we do not
    // classify universities); the key lets the API settle the ZAB step.
    postChecklist({ university }, programIds, controller.signal)
      .then((checklist) => setResult({ key, checklist }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof NotFoundError)
          setResult({ key, staleShortlist: true, error: error.message });
        else
          setResult({
            key,
            error: error instanceof Error ? error.message : String(error),
          });
      });
    return () => controller.abort();
    // programIds is part of `key`; the array itself changes identity only when the list changes.
  }, [key, programIds, university, ready]);

  const loading = !loadFailed && (!ready || result?.key !== key);
  const checklist = ready && !loading ? result?.checklist : undefined;

  return (
    <main className="flex flex-col gap-8">
      <section className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container p-6">
        <div className="flex flex-col gap-1">
          <span className="eyebrow">Egypt paperwork &amp; stamps · Line U6</span>
          <h1 className="text-headline-md md:text-headline-lg">Your checklist</h1>
        </div>
        <p className="card-meta max-w-prose">
          Steps marked &quot;Depends on your university&quot; differ between public
          and private universities: public ones get the registrar stamp, private
          ones a Higher Education stamp. Do the ones that match your university.
        </p>
        <Link to="/timeline">When to start each step: see your timeline</Link>
        {checklist && <ProgressSummary checklist={checklist} doneKeys={progress.keys} />}
        {checklist && (
          <PhaseTrack
            phases={groupByPhase(checklist.steps).map((g) => ({
              name: g.phase,
              complete: phaseProgress(g.items, progress.keys).complete,
            }))}
          />
        )}
      </section>

      {/* A tick that could not be saved: the list was put back, this says why. */}
      {progress.error && progress.status === 'ready' && (
        <p role="alert" className="error">
          Could not save your progress: {progress.error}
        </p>
      )}

      {loading && <p aria-live="polite">Loading…</p>}

      {loadFailed && (
        <div role="alert" className="error">
          <p>
            Could not load your saved data:{' '}
            {shortlist.error ?? profileState.error ?? progress.error}
          </p>
          <button
            onClick={() => {
              if (shortlist.status === 'error') shortlist.reload();
              if (profileState.status === 'error') loadProfile();
              if (progress.status === 'error') progress.reload();
            }}
          >
            Retry
          </button>
        </div>
      )}

      {ready && !loading && result?.staleShortlist && (
        <div role="alert" className="error">
          <p>
            A program on your list no longer exists ({result.error}). Clear the
            list and add your programs again.
          </p>
          <button onClick={shortlist.clear}>Clear my list</button>
        </div>
      )}

      {ready && !loading && result?.error && !result.staleShortlist && (
        <div role="alert" className="error">
          <p>Could not load your checklist: {result.error}</p>
          <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      )}

      {checklist && (
        <ChecklistView
          checklist={checklist}
          onRemove={shortlist.remove}
          doneKeys={progress.keys}
          onToggle={progress.toggle}
          hasPrograms={programIds.length > 0}
        />
      )}
    </main>
  );
}

// How far the student is (GM-43): a bar, the count, and the next step. Numbers come from
// `progressOf`, which counts only the steps every student needs.
function ProgressSummary({
  checklist,
  doneKeys,
}: {
  checklist: ChecklistResponse;
  doneKeys: string[];
}) {
  const p = progressOf(checklist.steps, doneKeys);
  if (p.total === 0 && p.conditionalOpen === 0) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="progress-summary">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-mono-md" aria-live="polite">
          {p.done} of {p.total} steps done · {p.percent}%
        </p>
        {p.nextTitle && (
          <p className="card-meta">
            Next: <strong>{p.nextTitle}</strong>
          </p>
        )}
        {!p.nextTitle && p.total > 0 && (
          <p className="card-meta">
            Every step you need is done. Check the rest below.
          </p>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Checklist progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={p.percent}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-high"
      >
        <div
          className="h-full rounded-full bg-ubahn-gold"
          style={{ width: `${p.percent}%` }}
        />
      </div>
      {p.conditionalOpen > 0 && (
        <p className="card-meta">
          {p.conditionalOpen} more {p.conditionalOpen === 1 ? 'step depends' : 'steps depend'}{' '}
          on your situation and {p.conditionalOpen === 1 ? 'is' : 'are'} not in
          the percentage.
        </p>
      )}
    </div>
  );
}

// Stitch's U-Bahn track, with the real phases of THIS checklist as the stations, in order. A
// station is filled in when every step you need in that phase is done (GM-43).
function PhaseTrack({
  phases,
}: {
  phases: Array<{ name: string; complete: boolean }>;
}) {
  if (phases.length < 2) return null;
  // The tram stands at the first phase that is not finished (at the last one when all are).
  const firstOpen = phases.findIndex((p) => !p.complete);
  const here = firstOpen === -1 ? phases.length - 1 : firstOpen;
  return (
    <div className="px-2 pt-2" aria-hidden data-testid="phase-track">
      <div className="relative">
        <div className="h-1.5 w-full rounded-full bg-ubahn-gold/40" />
        <div className="-mt-3 flex items-center justify-between">
          {phases.map((phase, i) =>
            i === here ? (
              <span
                key={i}
                data-complete={phase.complete}
                className="inline-flex size-7 items-center justify-center rounded-full bg-ubahn-gold text-on-gold"
              >
                <TramFront size={14} />
              </span>
            ) : (
              <span
                key={i}
                data-complete={phase.complete}
                className={
                  phase.complete
                    ? 'size-4 rounded-full border-2 border-surface-container bg-ubahn-gold'
                    : 'size-4 rounded-full border-2 border-ubahn-gold bg-surface-container'
                }
              />
            ),
          )}
        </div>
      </div>
      <div className="mt-2 hidden justify-between gap-2 sm:flex">
        {phases.map((phase, i) => (
          <span
            key={i}
            className="max-w-28 font-mono text-mono-sm text-on-surface-variant first:text-start last:text-end"
          >
            {phase.name}
          </span>
        ))}
      </div>
    </div>
  );
}

function ChecklistView({
  checklist,
  onRemove,
  doneKeys,
  onToggle,
  hasPrograms,
}: {
  checklist: ChecklistResponse;
  onRemove: (id: string) => void;
  doneKeys: string[];
  onToggle: (stepKey: string) => void;
  hasPrograms: boolean;
}) {
  const programNames = useMemo(
    () => new Map(checklist.programs.map((p) => [p.id, p.name])),
    [checklist.programs],
  );
  const stepTitles = useMemo(
    () => new Map(checklist.steps.map((s) => [s.step.key, s.step.title])),
    [checklist.steps],
  );
  const phases = groupByPhase(checklist.steps);

  return (
    <>
      <section className="section">
        <h2>Programs on your list</h2>
        {hasPrograms ? (
          <ul className="rows">
            {checklist.programs.map((p) => (
              <li key={p.id} className="flex-row flex-wrap items-center justify-between">
                <Link to={`/programs/${p.id}`}>{p.name}</Link>
                <button onClick={() => onRemove(p.id)}>Remove</button>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            Your list is empty, so this shows only the steps every student
            needs. <Link to="/programs">Add programs</Link> to see the steps that
            depend on them.
          </p>
        )}
      </section>

      {/* The API sends a code; the words are ours to choose. */}
      {checklist.notes.map((note) => (
        <p key={note.code} className="note">
          For{' '}
          {note.programIds.map((id) => programNames.get(id) ?? id).join(', ')}:
          you apply directly at the university, so there are no uni-assist
          steps. Check the program page for what to send.
        </p>
      ))}

      {phases.map(({ phase, items }, i) => {
        const count = phaseProgress(items, doneKeys);
        return (
          <section key={`${phase}-${i}`} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <LineBadge color="gold">{String(i + 1).padStart(2, '0')}</LineBadge>
              <h2 className="text-headline-md">{phase}</h2>
              {count.total > 0 && (
                <span className="font-mono text-mono-sm text-on-surface-variant">
                  {count.done} of {count.total} done
                </span>
              )}
            </div>
            <ol className="steps">
              {items.map((item) => (
                <ChecklistStepItem
                  key={item.step.key}
                  item={item}
                  programNames={programNames}
                  done={doneKeys.includes(item.step.key)}
                  onToggle={() => onToggle(item.step.key)}
                  lockedBy={lockedBy(checklist.steps, doneKeys, item.step.key)}
                />
              ))}
            </ol>
          </section>
        );
      })}

      {checklist.documents.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-headline-md">Documents</h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {checklist.documents.map((item) => (
              <ChecklistDocumentItem
                key={item.document.key}
                item={item}
                stepTitles={stepTitles}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
