import type { Requirement } from '../api/client';
import { SourceNote } from './SourceNote';

const KIND_LABEL: Record<string, string> = {
  aptitude: 'Aptitude test',
  interview: 'Interview',
  entrance_exam: 'Entrance exam',
};
const TEST_MODE_LABEL: Record<string, string> = {
  online: 'online',
  on_site: 'on site',
};

// `value` is free-form JSON, so read each field defensively and show only what exists.
function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

// Tests taken before acceptance. Three states, like every requirement: yes, no, unknown. A program
// can have several (a test, then an interview: GM-28e). No row at all means unknown (a missing row
// is "we don't know", never "no").
export function AdmissionTest({
  requirements,
}: {
  requirements: Requirement[];
}) {
  return (
    <section className="section">
      <h2>Admission test</h2>
      {requirements.length === 0 && (
        <p>Not known yet. Check the university&apos;s own page.</p>
      )}
      {requirements.map((requirement) => (
        <div key={requirement.id}>
          {requirement.status === 'yes' && (
            <TestDetails requirement={requirement} />
          )}
          {requirement.status === 'no' && (
            <>
              <p>No admission test.</p>
              <SourceNote source={requirement.source} />
            </>
          )}
          {requirement.status === 'unknown' && (
            <PossibleTest requirement={requirement} />
          )}
        </div>
      ))}
    </section>
  );
}

// The page mentions a test or an interview, but not for certain ("may be invited"). Show the
// sentence, so the student can judge it.
function PossibleTest({ requirement }: { requirement: Requirement }) {
  const kind = text(requirement.value?.kind);
  const label = kind ? (KIND_LABEL[kind] ?? kind).toLowerCase() : 'test';
  return (
    <>
      <p>
        The program page mentions a possible {label}, but does not say it is
        certain.
      </p>
      <SourceNote source={requirement.source} />
    </>
  );
}

function TestDetails({ requirement }: { requirement: Requirement }) {
  const value = requirement.value ?? {};
  const kind = text(value.kind);
  const mode = text(value.mode);
  const date = text(value.date);
  const dateNote = text(value.dateNote);
  return (
    <>
      <p>
        <strong>
          {(kind && (KIND_LABEL[kind] ?? kind)) || 'Test'}
          {mode && ` (${TEST_MODE_LABEL[mode] ?? mode})`}
        </strong>{' '}
        before you are accepted.
      </p>
      {/* The date is optional in the data: pages often do not publish it. Never guessed. */}
      <p>Date: {date ?? 'not published'}</p>
      {dateNote && <p>{dateNote}</p>}
      <SourceNote source={requirement.source} />
    </>
  );
}
