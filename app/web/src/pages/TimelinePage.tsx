import { CalendarArrowDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  NotFoundError,
  postChecklist,
  postTimeline,
  type ChecklistResponse,
  type Intake,
  type TimelineResponse,
} from '../api/client';
import { ProgramVerdictCard } from '../components/timeline/ProgramVerdictCard';
import { TimelineRoute } from '../components/timeline/TimelineRoute';
import { PageHeader } from '../components/ui/PageHeader';
import { formatDate, TERM_LABEL } from '../labels';
import { downloadIcs, toIcs } from '../lib/ics';
import { loadProfile, useProfile } from '../lib/profile';
import { useProgress } from '../lib/progress';
import { useShortlist } from '../lib/shortlist';
import { buildView, calendarEvents, type ViewStep } from '../lib/timeline';

const INTAKES: Intake[] = ['winter', 'summer'];
const isIntake = (value: unknown): value is Intake =>
  INTAKES.includes(value as Intake);

// The answer for ONE request. `key` says which request it belongs to (same idea as the checklist).
interface Result {
  key: string;
  checklist?: ChecklistResponse;
  timeline?: TimelineResponse;
  error?: string;
  staleShortlist?: boolean;
}

export function TimelinePage() {
  const shortlist = useShortlist();
  const profileState = useProfile();
  const progress = useProgress();
  const [params, setParams] = useSearchParams();

  const university = profileState.profile.university;
  // The URL wins, then the profile, then winter (and the page says it picked for you).
  const fromUrl = params.get('intake');
  const saved = profileState.profile.targetIntake;
  const intake: Intake = isIntake(fromUrl)
    ? fromUrl
    : isIntake(saved)
      ? saved
      : 'winter';
  const defaulted = !isIntake(fromUrl) && !isIntake(saved);

  const ready =
    shortlist.status === 'ready' &&
    profileState.status === 'ready' &&
    progress.status === 'ready';
  const loadFailed =
    shortlist.status === 'error' ||
    profileState.status === 'error' ||
    progress.status === 'error';

  const programIds = shortlist.ids;
  const doneKeys = progress.keys;
  const empty = ready && programIds.length === 0;

  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // Any change to what we send (or Retry) makes a new request key.
  const key = `${programIds.join(',')}|${university ?? ''}|${intake}|${doneKeys.join(',')}|${attempt}`;

  useEffect(() => {
    if (!ready || programIds.length === 0) return;
    const controller = new AbortController();
    async function load() {
      // The checklist has the titles and names; the timeline has the dates.
      const checklist = await postChecklist(
        { university },
        programIds,
        controller.signal,
      );
      // Only ticks for steps in this checklist: an old saved tick must not make the API refuse.
      const known = new Set(checklist.steps.map((s) => s.step.key));
      const timeline = await postTimeline(
        {
          profile: { university },
          programIds,
          targetIntake: intake,
          doneStepKeys: doneKeys.filter((k) => known.has(k)),
        },
        controller.signal,
      );
      setResult({ key, checklist, timeline });
    }
    load().catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setResult({
        key,
        staleShortlist: error instanceof NotFoundError,
        error: error instanceof Error ? error.message : String(error),
      });
    });
    return () => controller.abort();
  }, [key, programIds, university, intake, doneKeys, ready]);

  const loading = !loadFailed && (!ready || (!empty && result?.key !== key));
  const current = ready && !empty && !loading ? result : undefined;
  const { checklist, timeline } = current ?? {};
  const view = checklist && timeline ? buildView(timeline, checklist) : undefined;
  const events =
    view && timeline
      ? calendarEvents(view, timeline.today, intake, window.location.origin)
      : [];

  return (
    <main className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Counted back from your deadlines"
        title="Your timeline"
        aside={
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Intake" className="flex gap-1">
              {INTAKES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={intake === value}
                  className="aria-pressed:border-ubahn-gold aria-pressed:text-primary"
                  onClick={() => setParams({ intake: value }, { replace: true })}
                >
                  {TERM_LABEL[value]}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={events.length === 0}
              onClick={() =>
                downloadIcs(
                  `germany-assist-${intake}.ics`,
                  toIcs(events, new Date()),
                )
              }
            >
              <CalendarArrowDown size={16} aria-hidden /> Download calendar (.ics)
            </button>
          </div>
        }
      >
        <p className="card-meta">
          When to start each paper so you make the{' '}
          {TERM_LABEL[intake].toLowerCase()} deadlines of the programs on your
          list. Dates repeat every year: check the university. uni-assist or a
          university may have earlier cut-offs that we don't have.
        </p>
      </PageHeader>

      {ready && defaulted && (
        <p className="note">
          Your profile has no target intake, so this shows winter.{' '}
          <Link to="/profile">Set it in your profile</Link> or switch above.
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

      {empty && (
        <section className="section">
          <h2>No programs on your list yet</h2>
          <p>
            Dates are counted back from your programs' deadlines.{' '}
            <Link to="/programs">Add programs</Link> to see your timeline.
          </p>
        </section>
      )}

      {current?.staleShortlist && (
        <div role="alert" className="error">
          <p>
            A program on your list no longer exists ({current.error}). Clear the
            list and add your programs again.
          </p>
          <button onClick={shortlist.clear}>Clear my list</button>
        </div>
      )}

      {current?.error && !current.staleShortlist && (
        <div role="alert" className="error">
          <p>Could not load your timeline: {current.error}</p>
          <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      )}

      {view && timeline && checklist && (
        <Timeline view={view} timeline={timeline} checklist={checklist} />
      )}
    </main>
  );
}

function Timeline({
  view,
  timeline,
  checklist,
}: {
  view: ReturnType<typeof buildView>;
  timeline: TimelineResponse;
  checklist: ChecklistResponse;
}) {
  const names = new Map(checklist.programs.map((p) => [p.id, p.name]));
  const noDates = timeline.programs.every((p) => p.deadline === null);

  return (
    <>
      <section className="flex flex-col gap-4">
        <h2 className="text-headline-md">Your programs</h2>
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {timeline.programs.map((p) => (
            <ProgramVerdictCard
              key={p.programId}
              result={p}
              name={names.get(p.programId) ?? p.programId}
              tightDays={timeline.tightDays}
            />
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-headline-md">Your route</h2>
        {view.countedFrom && (
          <p className="card-meta">
            Dates are counted from your earliest deadline,{' '}
            {view.countedFrom.name} ({formatDate(view.countedFrom.date)}), unless
            a step says otherwise.
          </p>
        )}
        {noDates ? (
          <p className="note">
            None of your programs has a closing date for this intake. Try the
            other one.
          </p>
        ) : (
          <TimelineRoute items={view.route} />
        )}
        <p className="card-meta">
          Tick steps on <Link to="/checklist">your checklist</Link> and they
          leave this route.
        </p>
      </section>

      <StepList
        heading="No date yet"
        intro="None of your programs gives a date to count these back from."
        steps={view.undated}
      />
      <StepList
        heading="After admission"
        intro="These wait for your admission letter, so they have no dates."
        steps={view.afterAdmission}
      />
      {view.done.length > 0 && (
        <details className="section">
          <summary className="cursor-pointer">
            Done: {view.done.length}{' '}
            {view.done.length === 1 ? 'step' : 'steps'}
          </summary>
          <ul className="tips">
            {view.done.map((s) => (
              <li key={s.key}>{s.content.title}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function StepList({
  heading,
  intro,
  steps,
}: {
  heading: string;
  intro: string;
  steps: ViewStep[];
}) {
  if (steps.length === 0) return null;
  return (
    <section className="section">
      <h2>{heading}</h2>
      <p className="card-meta">{intro}</p>
      <ul className="tips">
        {steps.map((s) => (
          <li key={s.key}>
            {s.content.title}
            {s.conditional && <span className="card-meta"> (if it applies)</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
