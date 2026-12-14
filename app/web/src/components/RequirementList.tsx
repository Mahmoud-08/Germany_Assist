import type { Requirement } from '../api/client';
import { REQUIREMENT_LABEL, STATUS_LABEL } from '../labels';
import { LinkedText } from './LinkedText';
import { SourceNote } from './SourceNote';

// One readable line from the free-form `value` JSON. null means "nothing more to say":
// the status and the source quote are still shown.
function describe(r: Requirement): string | null {
  const v = r.value ?? {};
  if (typeof v.cefr === 'string') return `Level ${v.cefr}`;
  if (typeof v.worstAllowedGermanGrade === 'number') {
    // German grades are written with one decimal: 2 is "2.0".
    const g = v.worstAllowedGermanGrade;
    return `German grade ${Number.isInteger(g) ? g.toFixed(1) : g} or better (1.0 is best)`;
  }
  // The shapes a reading of the DAAD admission text adds (GM-28e).
  if (v.kind === 'ects' && typeof v.minimumEcts === 'number')
    return `At least ${v.minimumEcts} ECTS credits${typeof v.usualEcts === 'number' ? ` (${v.usualEcts} usually)` : ''}`;
  if (Array.isArray(v.fieldsAsWritten))
    return `Degree in: ${v.fieldsAsWritten.join('; ')}${v.listIsExhaustive === false ? ', or a related field' : ''}`;
  if (typeof v.asWritten === 'string') return `As written: ${v.asWritten}`;
  if (v.strength === 'recommended' || v.strength === 'optional')
    return `${v.strength === 'recommended' ? 'Recommended' : 'Optional'}, not required`;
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
              {describe(r) && (
                <p>
                  <LinkedText text={describe(r) ?? ''} />
                </p>
              )}
              <SourceNote source={r.source} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
