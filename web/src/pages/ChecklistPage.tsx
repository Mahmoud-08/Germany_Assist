import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  NotFoundError,
  postChecklist,
  type ChecklistResponse,
} from '../api/client';
import { ChecklistDocumentItem } from '../components/ChecklistDocumentItem';
import { ChecklistStepItem } from '../components/ChecklistStepItem';
import { groupByPhase } from '../lib/groupByPhase';
import { useProfile } from '../lib/profile';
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
  const university = useProfile().university; // a key from the list, or undefined

  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const programIds = shortlist.ids;
  // Any change to what we send (or Retry) makes a new request key.
  const key = `${programIds.join(',')}|${university ?? ''}|${attempt}`;

  useEffect(() => {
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
  }, [key, programIds, university]);

  const loading = result?.key !== key;
  const checklist = !loading ? result?.checklist : undefined;

  return (
    <main className="detail">
      <p>
        <Link to="/">← All programs</Link>
      </p>
      <h1>Your checklist</h1>

      <p className="card-meta">
        Steps marked &quot;Depends on your university&quot; differ between public
        and private universities: public ones get the registrar stamp, private
        ones the Supreme Council of Universities stamp. Do the one that matches
        your university.
      </p>

      {loading && <p aria-live="polite">Loading…</p>}

      {!loading && result?.staleShortlist && (
        <div role="alert" className="error">
          <p>
            A program on your list no longer exists ({result.error}). Clear the
            list and add your programs again.
          </p>
          <button onClick={shortlist.clear}>Clear my list</button>
        </div>
      )}

      {!loading && result?.error && !result.staleShortlist && (
        <div role="alert" className="error">
          <p>Could not load your checklist: {result.error}</p>
          <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      )}

      {checklist && (
        <ChecklistView
          checklist={checklist}
          onRemove={shortlist.remove}
          hasPrograms={programIds.length > 0}
        />
      )}
    </main>
  );
}

function ChecklistView({
  checklist,
  onRemove,
  hasPrograms,
}: {
  checklist: ChecklistResponse;
  onRemove: (id: string) => void;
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
              <li key={p.id}>
                <Link to={`/programs/${p.id}`}>{p.name}</Link>{' '}
                <button onClick={() => onRemove(p.id)}>Remove</button>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            Your list is empty, so this shows only the steps every student
            needs. <Link to="/">Add programs</Link> to see the steps that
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

      {phases.map(({ phase, items }) => (
        <section key={phase} className="section">
          <h2>{phase}</h2>
          <ol className="steps">
            {items.map((item) => (
              <ChecklistStepItem
                key={item.step.key}
                item={item}
                programNames={programNames}
              />
            ))}
          </ol>
        </section>
      ))}

      {checklist.documents.length > 0 && (
        <section className="section">
          <h2>Documents</h2>
          <ul className="rows">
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
