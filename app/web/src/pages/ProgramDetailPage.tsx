import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { getProgram, NotFoundError, type ProgramDetail } from '../api/client';
import { AdmissionTest } from '../components/AdmissionTest';
import { DeadlineList } from '../components/DeadlineList';
import { FeeList } from '../components/FeeList';
import { RequirementList } from '../components/RequirementList';
import { ProgramChecks } from '../components/ProgramChecks';
import { ChecklistLink } from '../components/ChecklistLink';
import { ShortlistButton } from '../components/ShortlistButton';
import { SourceNote } from '../components/SourceNote';
import { delistedNote, MODE_LABEL, TERM_LABEL } from '../labels';

// The answer for ONE request. `key` says which request it belongs to (same idea as the list page).
interface Result {
  key: string;
  program?: ProgramDetail;
  error?: string;
  notFound?: boolean;
}

export function ProgramDetailPage() {
  const { id = '' } = useParams();

  // Bumping `attempt` re-runs the effect, which is how the Retry button works.
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${id}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getProgram(id, controller.signal)
      .then((program) => setResult({ key, program }))
      .catch((error: unknown) => {
        // An aborted request is not a failure: the page closed or a newer request replaced it.
        if (controller.signal.aborted) return;
        if (error instanceof NotFoundError) setResult({ key, notFound: true });
        else
          setResult({
            key,
            error: error instanceof Error ? error.message : String(error),
          });
      });
    return () => controller.abort();
  }, [id, key]);

  const loading = result?.key !== key;
  const program = !loading ? result?.program : undefined;

  return (
    <main className="detail">
      <p>
        <Link to="/">← All programs</Link> · <ChecklistLink />
      </p>

      {loading && <p aria-live="polite">Loading…</p>}

      {!loading && result?.notFound && <p>This program does not exist.</p>}

      {!loading && result?.error && (
        <div role="alert" className="error">
          <p>Could not load this program: {result.error}</p>
          <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      )}

      {program && <ProgramDetailView program={program} />}
    </main>
  );
}

function ProgramDetailView({ program }: { program: ProgramDetail }) {
  const { university } = program;
  // The admission test has its own section; the rest go in the general list.
  const admissionTests = program.requirements.filter(
    (r) => r.type === 'admission_test',
  );
  const otherRequirements = program.requirements.filter(
    (r) => r.type !== 'admission_test',
  );

  return (
    <>
      <h1>{program.name}</h1>
      <p>
        {university.name}
        {university.city && `, ${university.city}`}
      </p>
      <div className="badges">
        {/* Trust rule: only say "verified" when the API says so. */}
        <span className={`badge badge-${program.verificationStatus}`}>
          {program.verificationStatus === 'verified' ? 'Verified' : 'Unverified'}
        </span>
      </div>
      {delistedNote(program.delistedAt) && (
        <p className="note" role="note">
          {delistedNote(program.delistedAt)}
        </p>
      )}
      <p>
        <ShortlistButton programId={program.id} />
      </p>

      <section className="section">
        <h2>Overview</h2>
        <dl className="facts">
          <dt>Degree</dt>
          <dd>{program.degreeType}</dd>
          <dt>Teaching language</dt>
          <dd>{program.teachingLanguages.join(', ') || 'Not known yet'}</dd>
          <dt>Study mode</dt>
          <dd>
            {program.studyModes.map((m) => MODE_LABEL[m] ?? m).join(', ') ||
              'Not known yet'}
          </dd>
          <dt>Beginning</dt>
          <dd>
            {program.startTerms.map((t) => TERM_LABEL[t] ?? t).join(' / ') ||
              'Not known yet'}
          </dd>
          <dt>Duration</dt>
          <dd>
            {program.durationSemesters !== null
              ? `${program.durationSemesters} semesters`
              : 'Not known yet'}
          </dd>
          {program.category && (
            <>
              <dt>Topic</dt>
              <dd>
                {[program.category, ...program.specialties].join(' · ')}
              </dd>
            </>
          )}
        </dl>
        <p>
          {program.officialUrl && (
            <a href={program.officialUrl} target="_blank" rel="noreferrer">
              Official programme page
            </a>
          )}
        </p>
        <SourceNote source={program.source} />
      </section>

      <AdmissionTest requirements={admissionTests} />
      <ProgramChecks
        requirements={
          program.requirementsCheckedAt
            ? {
                checkedAt: program.requirementsCheckedAt,
                sources: program.requirementsSources,
              }
            : null
        }
        steps={
          program.stepsCheckedAt
            ? {
                checkedAt: program.stepsCheckedAt,
                sources: program.stepsSources,
              }
            : null
        }
        openQuestions={program.openQuestions}
      />
      <RequirementList requirements={otherRequirements} />
      <FeeList fees={program.fees} />
      <DeadlineList deadlines={program.deadlines} />
    </>
  );
}
