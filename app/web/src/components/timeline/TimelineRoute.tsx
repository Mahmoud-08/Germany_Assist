import { Link } from 'react-router';
import { formatDate, formatDays } from '../../labels';
import type { DatedStep, RouteItem } from '../../lib/timeline';
import { ContentSourceNote } from '../ContentSourceNote';

// The dated part of the timeline as a U-Bahn line: one stop per item, already in date order.
// The line and the dots are drawn in index.css (.route).
export function TimelineRoute({ items }: { items: RouteItem[] }) {
  return (
    <ol className="route">
      {items.map((item) => {
        switch (item.kind) {
          case 'today':
            return (
              <li key="today" data-kind="today">
                <p className="font-mono text-mono-md tabular-nums">
                  Today, {formatDate(item.date)}
                </p>
              </li>
            );
          case 'step':
            return <StepStop key={item.key} step={item} />;
          default:
            return (
              <li key={`${item.kind}-${item.programId}`} data-kind={item.kind}>
                <p className="font-mono text-mono-md tabular-nums">
                  {formatDate(item.date)}
                </p>
                <h3 className="text-title-lg">
                  {item.kind === 'deadline' ? 'Deadline' : 'Applications open'}:{' '}
                  <Link to={`/programs/${item.programId}`}>{item.name}</Link>
                </h3>
              </li>
            );
        }
      })}
    </ol>
  );
}

function StepStop({ step }: { step: DatedStep }) {
  const { content } = step;
  // The date is worked out from the duration, so show where the duration comes from. A step
  // without its own time source shows the step's source.
  const source = content.estimated_days_source ?? content.source;

  return (
    <li data-kind="step" data-late={step.late}>
      <p className="font-mono text-mono-md tabular-nums">
        {step.action === 'start' ? 'Start by' : 'Finish by'}{' '}
        {formatDate(step.date)}
      </p>
      <h3 className="text-title-lg">{content.title}</h3>

      {(step.late || step.conditional || step.setBy) && (
        <div className="badges">
          {step.late && <span className="badge badge-late">Already late</span>}
          {step.conditional && (
            <span className="badge badge-conditional">If it applies</span>
          )}
          {step.setBy && <span className="badge">Date set by {step.setBy}</span>}
        </div>
      )}

      <p className="card-meta">
        {step.durationDays === null
          ? "We don't know how long this takes, so start earlier"
          : `Takes ${formatDays(step.durationDays)}, finish by ${formatDate(step.finishBy)}`}
        {source.url === 'first-hand' && ' · from experience'}
      </p>
      <ContentSourceNote
        source={source}
        verified={
          content.estimated_days_source
            ? undefined
            : content.verified_at !== undefined
        }
      />
    </li>
  );
}
