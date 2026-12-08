import type { Deadline } from '../api/client';
import { egyptianDeadlines } from '../lib/egyptianDeadlines';
import { formatDayMonth, ROUTE_LABEL, TERM_LABEL } from '../labels';
import { SourceNote } from './SourceNote';

// The window repeats every year, so it has a month and a day but no year.
function formatWindow(d: Deadline): string {
  const opens = formatDayMonth(d.opensMonth, d.opensDay);
  const closes = formatDayMonth(d.closesMonth, d.closesDay);
  if (opens && closes) return `${opens} to ${closes}`;
  if (closes) return `until ${closes}`;
  if (opens) return `from ${opens}`;
  return 'dates not published';
}

export function DeadlineList({ deadlines }: { deadlines: Deadline[] }) {
  const rows = egyptianDeadlines(deadlines);
  return (
    <section className="section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-headline-md">Deadlines</h2>
        {/* True by construction: egyptianDeadlines keeps only the rows for applicants from Egypt. */}
        {rows.length > 0 && (
          <span className="rounded-sm bg-ubahn-gold px-2 py-0.5 font-mono text-mono-sm text-on-gold">
            YOUR TRACK · NON-EU
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <p>Not known yet.</p>
      ) : (
        <>
          <p className="card-meta">
            Shown for applicants from outside the EU, which includes Egypt. Dates repeat every
            year: check the university for the current one.
          </p>
          <ul className="rows">
            {rows.map((d) => (
              <li key={d.id} className="border-ubahn-gold/60">
                <span className="eyebrow">{TERM_LABEL[d.intake]} semester</span>
                <p className="text-title-lg tabular-nums">{formatWindow(d)}</p>
                <p>
                  Apply {ROUTE_LABEL[d.applicationRoute]}
                  {d.applicationUrl && (
                    <>
                      {' · '}
                      <a href={d.applicationUrl} target="_blank" rel="noreferrer">
                        Application portal
                      </a>
                    </>
                  )}
                </p>
                <SourceNote source={d.source} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
