import type { ChecklistStep } from '../api/client';
import { formatCost, formatDays } from '../labels';
import { ContentSourceNote } from './ContentSourceNote';

interface Props {
  item: ChecklistStep;
  // program id -> name, to say which shortlisted programs cause this step
  programNames: Map<string, string>;
}

// Why a step is only "maybe": the first missing fact decides the words.
function conditionalReason(facts: ChecklistStep['unknownFacts']): string {
  if (facts.includes('degree_in_anabin'))
    return 'Depends on your degree in anabin';
  if (facts.includes('university_status'))
    return 'Check your university in anabin';
  return 'Depends on your university';
}

export function ChecklistStepItem({ item, programNames }: Props) {
  const { step } = item;
  const neededBy = item.neededBy.map((id) => programNames.get(id) ?? id);

  return (
    <li>
      <details className="step">
        <summary>
          <span className="step-title">{step.title}</span>
          <span className="badges">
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
                {step.where}
                {/* Egyptian places show in Arabic in both languages (when we have it). */}
                {step.ar?.where_ar && (
                  <span lang="ar" dir="rtl">
                    {' · '}
                    {step.ar.where_ar}
                  </span>
                )}
              </dd>
            </>
          )}
          <dt>Cost</dt>
          <dd>{formatCost(step.cost)}</dd>
          <dt>Time</dt>
          <dd>{formatDays(step.estimated_days)}</dd>
          {step.applies_to && (
            <>
              <dt>Applies to</dt>
              <dd>{step.applies_to}</dd>
            </>
          )}
        </dl>

        {step.warnings.length > 0 && (
          <ul className="warnings">
            {step.warnings.map((w) => (
              <li key={w}>
                <strong>Warning:</strong> {w}
              </li>
            ))}
          </ul>
        )}
        {step.tips.length > 0 && (
          <ul className="tips">
            {step.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}

        <ContentSourceNote
          source={step.source}
          verified={step.verified_at !== undefined}
        />
      </details>
    </li>
  );
}
