import { Link } from 'react-router';
import type { ProgramListItem } from '../api/client';

import { TERM_LABEL } from '../labels';
import { ShortlistButton } from './ShortlistButton';

export function ProgramCard({ program }: { program: ProgramListItem }) {
  const { university } = program;
  return (
    <li className="card">
      <h2>
        <Link to={`/programs/${program.id}`}>{program.name}</Link>
      </h2>
      <p>
        {university.name}, {university.city}
      </p>
      <p className="card-meta">
        {program.teachingLanguages.join(', ')}
        {' · '}
        {program.startTerms.map((t) => TERM_LABEL[t] ?? t).join(' / ')}
        {program.durationSemesters !== null &&
          ` · ${program.durationSemesters} semesters`}
      </p>
      {program.specialties.length > 0 && (
        <p className="card-meta">{program.specialties.join(' · ')}</p>
      )}
      <div className="badges">
        {/* Trust rule: only say "verified" when the API says so. */}
        <span className={`badge badge-${program.verificationStatus}`}>
          {program.verificationStatus === 'verified' ? 'Verified' : 'Unverified'}
        </span>
        {/* The API only sends confirmed tests, so any entry means this program has one. */}
        {program.requirements.length > 0 && (
          <span className="badge badge-test">Admission test</span>
        )}
      </div>
      <p>
        <ShortlistButton programId={program.id} />
      </p>
    </li>
  );
}
