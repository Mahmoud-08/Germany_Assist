import type { Requirement } from '../api/client';
import { REQUIREMENT_LABEL, STATUS_LABEL } from '../labels';
import { SourceNote } from './SourceNote';

// One readable line from the free-form `value` JSON. null means "nothing more to say":
// the status and the source quote are still shown.
function describe(r: Requirement): string | null {
  const v = r.value ?? {};
  if (typeof v.cefr === 'string') return `Level ${v.cefr}`;
  if (typeof v.worstAllowedGermanGrade === 'number')
    return `German grade ${v.worstAllowedGermanGrade} or better (1.0 is best)`;
  if (typeof v.summary === 'string') return v.summary;
  if (typeof v.body === 'string') return v.body;
  return null;
}

export function RequirementList({
  requirements,
}: {
  requirements: Requirement[];
}) {
  return (
    <section className="section">
      <h2>Requirements</h2>
      {requirements.length === 0 ? (
        <p>Not known yet.</p>
      ) : (
        <ul className="rows">
          {requirements.map((r) => (
            <li key={r.id}>
              <p>
                <strong>{REQUIREMENT_LABEL[r.type] ?? r.type}</strong>
                {' · '}
                {STATUS_LABEL[r.status]}
              </p>
              {describe(r) && <p>{describe(r)}</p>}
              <SourceNote source={r.source} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
