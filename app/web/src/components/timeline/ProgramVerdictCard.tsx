import { Link } from 'react-router';
import type {
  ScheduleSummary,
  TimelineProgramResult,
  TimelineVerdict,
} from '../../api/client';
import { formatDate } from '../../labels';
import { conflictText, VERDICT_LABEL } from '../../lib/timeline';

// The outcome colors of the match reasons: green, amber, red. No dates = no color.
const VERDICT_CLASS: Record<TimelineVerdict, string> = {
  on_track: 'outcome outcome-met',
  tight: 'outcome outcome-check_yourself',
  impossible: 'outcome outcome-not_met',
  no_deadline: 'outcome',
};

// "13 Apr 2027, 118 spare days" or "1 Dec 2026, 15 days ago".
function startText({ latestStart, slackDays }: ScheduleSummary): string {
  const n = Math.abs(slackDays);
  const days = `${n} ${n === 1 ? 'day' : 'days'}`;
  return `${formatDate(latestStart)}, ${slackDays < 0 ? `${days} ago` : `${days} to spare`}`;
}

// One shortlisted program: can you still make its deadline?
export function ProgramVerdictCard({
  result,
  name,
  tightDays,
}: {
  result: TimelineProgramResult;
  name: string;
  tightDays: number;
}) {
  const { schedule, ifConditionalApply } = result;
  // Only worth saying when the "maybe" steps would move the date.
  const conditional =
    ifConditionalApply &&
    ifConditionalApply.latestStart !== schedule?.latestStart
      ? ifConditionalApply
      : null;

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-outline-variant bg-surface-container p-5">
      <span className={`${VERDICT_CLASS[result.verdict]} self-start`}>
        {VERDICT_LABEL[result.verdict]}
      </span>
      <h3 className="text-title-lg">{name}</h3>

      {result.deadline && schedule && (
        <dl className="facts tabular-nums">
          <dt>Deadline</dt>
          <dd>{formatDate(result.deadline)}</dd>
          <dt>Opens</dt>
          <dd>{result.opensOn ? formatDate(result.opensOn) : 'Not published'}</dd>
          <dt>Start by</dt>
          <dd>{startText(schedule)}</dd>
        </dl>
      )}

      {result.verdict === 'tight' && (
        <p className="card-meta">
          Tight means under {tightDays} spare days. That limit is our own rule
          of thumb.
        </p>
      )}

      {conditional && (
        <p className="note">
          If every “if it applies” step applies to you, start by{' '}
          {startText(conditional)}
          {conditional.verdict === 'impossible' && ': not enough time'}
        </p>
      )}

      {result.conflicts.length > 0 && (
        <ul className="warnings card-meta">
          {result.conflicts.map((c) => (
            <li key={c.code}>{conflictText(c)}</li>
          ))}
        </ul>
      )}

      <Link to={`/programs/${result.programId}`} className="card-meta">
        Program page and deadline source
      </Link>
    </li>
  );
}
