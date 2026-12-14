import type { ProgramCheck } from '../api/client';
import { formatDate } from '../labels';
import { linkLabels } from '../lib/links';
import { LinkedText } from './LinkedText';

// Trust rule: say what was read. There are two checks. "Matching requirements" is about what the
// student HAS (English, German, grade, GRE, degree): with a date, anything the full list does not
// mention is not required. "Application steps" is about what the student DOES (documents, tests,
// essay, deadlines). A program is "fully checked" only when both were read in full.
export function ProgramChecks({
  requirements,
  steps,
  openQuestions,
  compact = false,
}: {
  requirements: ProgramCheck | null;
  steps: ProgramCheck | null;
  openQuestions: string[];
  // compact (match cards): only the matching line and how many questions are open.
  compact?: boolean;
}) {
  const fullyChecked = requirements !== null && steps !== null;
  return (
    <div className="checks">
      {fullyChecked && (
        <div className="badges">
          <span className="badge badge-verified">Fully checked</span>
        </div>
      )}
      <p className="card-meta">
        <strong>Matching requirements (what you need to have): </strong>
        {requirements ? (
          <>
            read in full on {formatDate(requirements.checkedAt)}, so anything
            they do not list is not required. <Pages sources={requirements.sources} />
          </>
        ) : (
          'only the DAAD summary has been read, so requirements it does not list are not known yet.'
        )}
      </p>
      {!compact && (
        <p className="card-meta">
          <strong>Application steps (what you need to do): </strong>
          {steps ? (
            <>
              read in full on {formatDate(steps.checkedAt)}.{' '}
              <Pages sources={steps.sources} />
            </>
          ) : (
            'not read in full yet.'
          )}
        </p>
      )}
      {openQuestions.length > 0 &&
        (compact ? (
          <p className="card-meta">
            {openQuestions.length}{' '}
            {openQuestions.length === 1 ? 'question' : 'questions'} about the
            application steps to confirm with the university (see the program
            page).
          </p>
        ) : (
          <div className="note">
            <p>
              <strong>Still to confirm with the university:</strong>
            </p>
            <ul>
              {openQuestions.map((question) => (
                <li key={question}>
                  <LinkedText text={question} />
                </li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}

function Pages({ sources }: { sources: string[] }) {
  const labels = linkLabels(sources);
  return (
    <>
      Read:{' '}
      {sources.map((url, i) => (
        <span key={url}>
          {i > 0 && ', '}
          <a href={url} target="_blank" rel="noreferrer">
            {labels[i]}
          </a>
        </span>
      ))}
    </>
  );
}
