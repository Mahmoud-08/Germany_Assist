import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { ProgramListItem } from '../api/client';

import { TERM_LABEL } from '../labels';
import { ShortlistButton } from './ShortlistButton';

// The "ticket" card from the Stitch program search (GM-64). The fact grid shows only what the list
// API sends: Stitch's tuition chip and "Non-EU due" date are not in this answer, so they are left out
// rather than guessed (both are on the program page, with sources).
// `children` sits under the card's details: the matches page puts the reasons there.
// `titleLevel` is the heading level of the program name: 2 on the list page, 3 on the matches
// page where the group headings (Eligible, ...) are the h2s above the cards.
// `notes` (GM-69): what this card does not know for the filters that are on ("Tuition not known").
// The program is listed because an unknown is never hidden; the note says why it is here.
export function ProgramCard({
  program,
  children,
  titleLevel = 2,
  notes = [],
}: {
  program: ProgramListItem;
  children?: ReactNode;
  titleLevel?: 2 | 3;
  notes?: string[];
}) {
  const { university } = program;
  const Title = `h${titleLevel}` as const;
  const facts = [
    { label: 'City', value: university.city || 'Not known yet' },
    { label: 'Language', value: program.teachingLanguages.join(', ') || 'Not known yet' },
    {
      label: 'Duration',
      value:
        program.durationSemesters !== null
          ? `${program.durationSemesters} semesters`
          : 'Not known yet',
    },
    {
      label: 'Starts',
      value: program.startTerms.map((t) => TERM_LABEL[t] ?? t).join(' / ') || 'Not known yet',
    },
  ];

  return (
    <li className="flex h-full flex-col justify-between gap-4 rounded-lg border border-outline-variant bg-surface-container p-6 transition hover:border-ubahn-gold">
      <div className="flex flex-col gap-4">
        {/* Phones: badges under the title (side by side they pushed the card wider than the
            screen). From `sm` up: title left, badges right. */}
        <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <span className="eyebrow">{university.name}</span>
            <Title className="text-headline-sm">
              <Link to={`/programs/${program.id}`} className="text-on-surface">
                {program.name}
              </Link>
            </Title>
          </div>
          <div className="badges sm:shrink-0 sm:justify-end">
            {/* Trust rule: only say "verified" when the API says so. */}
            <span className={`badge badge-${program.verificationStatus}`}>
              {program.verificationStatus === 'verified' ? 'Verified' : 'Unverified'}
            </span>
            {/* The API only sends confirmed tests, so any entry means this program has one. */}
            {program.requirements.length > 0 && (
              <span className="badge badge-test">Admission test</span>
            )}
            {notes.map((note) => (
              <span key={note} className="badge badge-conditional">
                {note}
              </span>
            ))}
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-2 border-y border-dashed border-outline-variant py-2 sm:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="eyebrow">{f.label}</dt>
              <dd className="text-label-md">{f.value}</dd>
            </div>
          ))}
        </dl>
        {program.specialties.length > 0 && (
          <p className="card-meta">{program.specialties.join(' · ')}</p>
        )}
      </div>

      {children}

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ShortlistButton programId={program.id} />
        <Link
          to={`/programs/${program.id}`}
          className="inline-flex items-center gap-1 text-label-md"
          aria-label={`Details: ${program.name}`}
        >
          Details
          <ArrowRight size={16} aria-hidden />
        </Link>
      </footer>
    </li>
  );
}
