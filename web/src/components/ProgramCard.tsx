import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { ProgramListItem } from '../api/client';

import { TERM_LABEL } from '../labels';
import { ShortlistButton } from './ShortlistButton';

// `children` sits under the card's details: the matches page puts the reasons there.
// `titleLevel` is the heading level of the program name: 2 on the list page, 3 on the matches
// page where the group headings (Eligible, ...) are the h2s above the cards.
export function ProgramCard({
  program,
  children,
  titleLevel = 2,
}: {
  program: ProgramListItem;
  children?: ReactNode;
  titleLevel?: 2 | 3;
}) {
  const { university } = program;
  const Title = `h${titleLevel}` as const;
  return (
    <li className="card">
      <Title>
        <Link to={`/programs/${program.id}`}>{program.name}</Link>
      </Title>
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
      {children}
    </li>
  );
}
