import { ArrowLeft, ExternalLink, Globe, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { getProgram, NotFoundError, type ProgramDetail } from '../api/client';
import { AdmissionTest } from '../components/AdmissionTest';
import { DeadlineList } from '../components/DeadlineList';
import { FeeList } from '../components/FeeList';
import { RequirementList } from '../components/RequirementList';
import { ProgramChecks } from '../components/ProgramChecks';
import { ShortlistButton } from '../components/ShortlistButton';
import { SourceNote } from '../components/SourceNote';
import { UniversityDocuments } from '../components/UniversityDocuments';
import { LineBadge } from '../components/ui/LineBadge';
import { delistedNote, MODE_LABEL, TERM_LABEL } from '../labels';
import { contactEmailOf } from '../lib/contactEmail';

// The answer for ONE request. `key` says which request it belongs to (same idea as the list page).
interface Result {
  key: string;
  program?: ProgramDetail;
  error?: string;
  notFound?: boolean;
}

export function ProgramDetailPage() {
  const { id = '' } = useParams();

  // Bumping `attempt` re-runs the effect, which is how the Retry button works.
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${id}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getProgram(id, controller.signal)
      .then((program) => setResult({ key, program }))
      .catch((error: unknown) => {
        // An aborted request is not a failure: the page closed or a newer request replaced it.
        if (controller.signal.aborted) return;
        if (error instanceof NotFoundError) setResult({ key, notFound: true });
        else
          setResult({
            key,
            error: error instanceof Error ? error.message : String(error),
          });
      });
    return () => controller.abort();
  }, [id, key]);

  const loading = result?.key !== key;
  const program = !loading ? result?.program : undefined;

  return (
    <main className="flex flex-col gap-8">
      <Link
        to="/programs"
        className="inline-flex items-center gap-1 self-start text-label-md text-on-surface-variant"
      >
        <ArrowLeft size={16} aria-hidden />
        All programs
      </Link>

      {loading && <p aria-live="polite">Loading…</p>}

      {!loading && result?.notFound && <p>This program does not exist.</p>}

      {!loading && result?.error && (
        <div role="alert" className="error">
          <p>Could not load this program: {result.error}</p>
          <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      )}

      {program && <ProgramDetailView program={program} />}
    </main>
  );
}

function ProgramDetailView({ program }: { program: ProgramDetail }) {
  const { university } = program;
  // The admission test has its own section; the rest go in the general list.
  const admissionTests = program.requirements.filter(
    (r) => r.type === 'admission_test',
  );
  const otherRequirements = program.requirements.filter(
    (r) => r.type !== 'admission_test',
  );
  const facts = [
    { label: 'Degree', value: program.degreeType },
    {
      label: 'Teaching language',
      value: program.teachingLanguages.join(', ') || 'Not known yet',
    },
    {
      label: 'Study mode',
      value: program.studyModes.map((m) => MODE_LABEL[m] ?? m).join(', ') || 'Not known yet',
    },
    {
      label: 'Beginning',
      value: program.startTerms.map((t) => TERM_LABEL[t] ?? t).join(' / ') || 'Not known yet',
    },
    {
      label: 'Duration',
      value:
        program.durationSemesters !== null
          ? `${program.durationSemesters} semesters`
          : 'Not known yet',
    },
    ...(program.category
      ? [{ label: 'Topic', value: [program.category, ...program.specialties].join(' · ') }]
      : []),
  ];

  return (
    <>
      {/* The header "ticket" (Stitch): who, what, the two actions, then the overview facts. */}
      <section className="flex flex-col gap-6 rounded-lg border border-outline-variant bg-surface-container p-6 md:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {university.city && (
                <LineBadge color="gold">{university.city.toUpperCase()}</LineBadge>
              )}
              <span className="eyebrow">{university.name}</span>
            </div>
            <h1 className="text-display-sm text-balance md:text-display-md">{program.name}</h1>
            <div className="badges">
              {/* Trust rule: only say "verified" when the API says so. */}
              <span className={`badge badge-${program.verificationStatus}`}>
                {program.verificationStatus === 'verified' ? 'Verified' : 'Unverified'}
              </span>
            </div>
            <ContactLinks
              website={university.website}
              email={contactEmailOf(program.extra)}
              admissions={program.universityDocuments.admissionsContact}
            />
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {program.officialUrl && (
              <a
                href={program.officialUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-md bg-ubahn-gold px-6 py-2 text-label-lg text-on-gold no-underline hover:no-underline hover:opacity-90"
              >
                Official programme page
                <ExternalLink size={16} aria-hidden />
              </a>
            )}
            <ShortlistButton programId={program.id} />
          </div>
        </div>

        {delistedNote(program.delistedAt) && (
          <p className="note" role="note">
            {delistedNote(program.delistedAt)}
          </p>
        )}

        <div className="flex flex-col gap-2 border-t border-dashed border-outline-variant pt-6">
          <h2 className="sr-only">Overview</h2>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label} className="flex flex-col gap-1">
                <dt className="eyebrow">{f.label}</dt>
                <dd className="text-title-lg">{f.value}</dd>
              </div>
            ))}
          </dl>
          {/* One source for the overview: the page these facts were read from. */}
          <SourceNote source={program.source} />
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-5">
          <DeadlineList deadlines={program.deadlines} />
          <FeeList fees={program.fees} />
        </div>
        <div className="flex flex-col gap-6 lg:col-span-7">
          <section className="section">
            <h2>What we have read</h2>
            <ProgramChecks
              requirements={
                program.requirementsCheckedAt
                  ? {
                      checkedAt: program.requirementsCheckedAt,
                      sources: program.requirementsSources,
                    }
                  : null
              }
              steps={
                program.stepsCheckedAt
                  ? {
                      checkedAt: program.stepsCheckedAt,
                      sources: program.stepsSources,
                    }
                  : null
              }
              openQuestions={program.openQuestions}
            />
          </section>
          <AdmissionTest requirements={admissionTests} />
          <RequirementList requirements={otherRequirements} />
          <UniversityDocuments docs={program.universityDocuments} />
        </div>
      </div>
    </>
  );
}

// GM-65: the two contacts from the program's DAAD page, next to the official programme page
// button. The university's homepage (the university's name in DAAD's contact box) and the
// program's contact address (DAAD's "Email" button). A contact we don't have is simply not shown.
// GM-68: plus the admissions contact the university's own pages name, with its quote.
function ContactLinks({
  website,
  email,
  admissions,
}: {
  website: string | null;
  email: string | null;
  admissions: ProgramDetail['universityDocuments']['admissionsContact'];
}) {
  // The same address as DAAD's is shown once.
  const extra =
    admissions && admissions.email.toLowerCase() !== email?.toLowerCase()
      ? admissions
      : null;
  if (!website && !email && !extra) return null;
  return (
    <ul aria-label="Contact" className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-label-md">
      {website && (
        <li>
          <a
            href={website}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5"
          >
            <Globe size={16} aria-hidden />
            University website
          </a>
        </li>
      )}
      {email && (
        <li>
          <a href={`mailto:${email}`} className="inline-flex items-center gap-1.5 break-all">
            <Mail size={16} aria-hidden />
            {email}
          </a>
        </li>
      )}
      {extra && (
        <li>
          <a
            href={`mailto:${extra.email}`}
            className="inline-flex items-center gap-1.5 break-all"
            title={`From the university's page: "${extra.quote}"`}
          >
            <Mail size={16} aria-hidden />
            {extra.office ? `${extra.office}: ` : 'Admissions: '}
            {extra.email}
          </a>
        </li>
      )}
    </ul>
  );
}
