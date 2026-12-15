import type { ChecklistStep, ContentSource } from '../api/client';
import { formatCost, formatDays } from '../labels';
import { ContentSourceNote } from './ContentSourceNote';
import { LinkedText } from './LinkedText';
import { PlaceList } from './PlaceList';
import { StepLinks } from './StepLinks';

interface Props {
  item: ChecklistStep;
  // program id -> name, to say which shortlisted programs cause this step
  programNames: Map<string, string>;
  // GM-43: has the student ticked this step, and what to do when they click the box
  done: boolean;
  onToggle: () => void;
  // Set when the other step of a "pick one" pair is ticked: the title of that step. The box is
  // locked until it is un-ticked.
  lockedBy?: string;
}

// Why a step is only "maybe": the first missing fact decides the words.
function conditionalReason(facts: ChecklistStep['unknownFacts']): string {
  if (facts.includes('degree_in_anabin'))
    return 'Depends on your degree in anabin';
  if (facts.includes('university_status'))
    return 'Check your university in anabin';
  return 'Depends on your university';
}

// A number with its own source (GM-65): a first-hand fee on an official step is marked, so it
// never looks official.
function OwnSource({ source }: { source?: ContentSource }) {
  if (!source) return null;
  return (
    <>
      {source.url === 'first-hand' && (
        <span className="card-meta"> · from experience</span>
      )}
      <ContentSourceNote source={source} />
    </>
  );
}

export function ChecklistStepItem({
  item,
  programNames,
  done,
  onToggle,
  lockedBy,
}: Props) {
  const { step } = item;
  const neededBy = item.neededBy.map((id) => programNames.get(id) ?? id);

  return (
    <li>
      <details className="step">
        <summary>
          {/* A box inside the summary does not open or close the step when it is clicked. */}
          <input
            type="checkbox"
            checked={done}
            onChange={onToggle}
            disabled={lockedBy !== undefined}
            aria-label={`Mark done: ${step.title}`}
          />
          <span className={done ? 'step-title step-done' : 'step-title'}>
            {step.title}
          </span>
          <span className="badges">
            {step.choose_one && (
              <span className="badge">
                {lockedBy
                  ? `Locked: you ticked “${lockedBy}”`
                  : 'Pick one of the two'}
              </span>
            )}
            {item.status === 'conditional' && (
              <span className="badge badge-conditional">
                {conditionalReason(item.unknownFacts)}
              </span>
            )}
            {neededBy.length > 0 && (
              <span className="badge">For: {neededBy.join(', ')}</span>
            )}
          </span>
        </summary>

        <dl className="facts">
          {step.where && (
            <>
              <dt>Where</dt>
              <dd>
                <LinkedText text={step.where} />
                {/* Egyptian places show in Arabic in both languages (when we have it). */}
                {step.ar?.where_ar && (
                  <>
                    {' · '}
                    <span lang="ar" dir="rtl">
                      <LinkedText text={step.ar.where_ar} />
                    </span>
                  </>
                )}
              </dd>
            </>
          )}
          <dt>Cost</dt>
          <dd>
            {formatCost(step.cost)}
            <OwnSource source={step.cost?.source} />
          </dd>
          <dt>Time</dt>
          <dd>
            {formatDays(step.estimated_days)}
            <OwnSource source={step.estimated_days_source} />
          </dd>
          {step.applies_to && (
            <>
              <dt>Applies to</dt>
              <dd>
                <LinkedText text={step.applies_to} />
              </dd>
            </>
          )}
        </dl>

        <PlaceList places={step.places} />

        {step.warnings.length > 0 && (
          <ul className="warnings">
            {step.warnings.map((w) => (
              <li key={w}>
                <strong>Warning:</strong> <LinkedText text={w} />
              </li>
            ))}
          </ul>
        )}
        {step.tips.length > 0 && (
          <ul className="tips">
            {step.tips.map((t) => (
              <li key={t}>
                <LinkedText text={t} />
              </li>
            ))}
          </ul>
        )}

        <StepLinks links={step.links} kind={step.links_kind} />

        <ContentSourceNote
          source={step.source}
          verified={step.verified_at !== undefined}
        />
      </details>
    </li>
  );
}
