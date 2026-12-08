import { ArrowRight, TramFront } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { getPrograms } from '../api/client';
import { LineBadge } from '../components/ui/LineBadge';

// The front page (GM-64, Stitch screen 1). The design's sample "ticket" showed a made-up program,
// fee and deadline; here every line is either a true statement about the app or a number from the
// API. If the count cannot load, the ticket says so instead of guessing.
export function LandingPage() {
  const [total, setTotal] = useState<number | null | 'error'>(null);
  useEffect(() => {
    const controller = new AbortController();
    getPrograms({}, controller.signal)
      .then((page) => setTotal(page.meta.total))
      .catch(() => {
        if (!controller.signal.aborted) setTotal('error');
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="flex flex-col gap-12">
      {/* Hero */}
      <section className="grid grid-cols-1 items-center gap-8 py-4 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-outline-variant bg-surface-container px-2 py-1">
            <LineBadge color="red">U2</LineBadge>
            <span className="font-mono text-mono-sm text-energy">CAIRO → GERMANY</span>
          </span>
          <h1 className="text-display-sm text-balance md:text-display-lg">
            Your direct line from Cairo to a German Master&apos;s.
          </h1>
          <p className="max-w-prose text-body-md text-pretty text-on-surface-variant md:text-body-lg">
            Find Computer Science and Engineering programs, see which documents and
            stamps you need in Egypt, and check what each program asks of you. Every
            fact shows where it comes from.
          </p>

          <RouteTrack />

          <div className="flex flex-wrap gap-4">
            <Link
              to="/programs"
              className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-linear-to-r from-ubahn-gold to-ubahn-amber px-8 py-3 text-label-lg text-on-gold no-underline hover:no-underline hover:opacity-95"
            >
              <TramFront size={18} aria-hidden />
              Explore programs
            </Link>
            <Link
              to="/checklist"
              className="inline-flex min-h-12 items-center rounded-lg border border-outline-variant bg-surface-container px-6 py-3 text-label-lg text-on-surface no-underline hover:border-energy-cyan hover:no-underline"
            >
              Cairo checklist
            </Link>
          </div>
        </div>

        <div className="relative py-4 lg:col-span-5">
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-3 rounded-2xl bg-linear-to-tr from-ubahn-red/25 via-ubahn-gold/20 to-energy-cyan/25 blur-xl"
          />
          <Ticket total={total} />
        </div>
      </section>

      {/* What the app does */}
      <section className="flex flex-col gap-6">
        <div className="max-w-prose">
          <h2 className="text-headline-md md:text-headline-lg">Built for Egyptian applicants.</h2>
          <p className="text-on-surface-variant">
            From your first shortlist to the papers you stamp in Cairo.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <Feature
            badge={<LineBadge color="cyan">U7 · SEARCH</LineBadge>}
            title="Program search"
            text="Filter by subject, language, start semester and type of university."
            to="/programs"
            link="Browse programs"
          />
          <Feature
            badge={<LineBadge color="gold">U2 · MATCH</LineBadge>}
            title="Your matches"
            text="Fill in your profile once and see which requirements you meet, and what is still open."
            to="/matches"
            link="See your matches"
          />
          <Feature
            badge={<LineBadge color="red">U6 · STAMPS</LineBadge>}
            title="Cairo checklist"
            text="The steps and documents for your shortlist, with where to go, the cost and the time."
            to="/checklist"
            link="Open checklist"
          />
        </div>
      </section>

      {/* How it works */}
      <section className="flex flex-col gap-6">
        <h2 className="text-headline-md md:text-headline-lg">3 stations to Germany</h2>
        <ol className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <Station n={1} color="bg-ubahn-gold" title="Tell us about you">
            Your degree, grade and tests. It stays in this browser.
          </Station>
          <Station n={2} color="bg-ubahn-red" title="Shortlist programs">
            Compare what each program asks for, with the source of every line.
          </Station>
          <Station n={3} color="bg-energy-cyan" title="Follow your checklist">
            Stamps, translations and applications, in order.
          </Station>
        </ol>
      </section>
    </div>
  );
}

// Cairo -> three stations -> Germany, with the little train riding the line (Stitch's hero track).
function RouteTrack() {
  return (
    <div
      aria-hidden
      className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-low p-6"
    >
      <div className="flex items-center justify-between font-mono text-mono-sm">
        <span>CAIRO (CAI)</span>
        <span className="text-energy">EXPRESS LINE</span>
        <span>GERMANY (DE)</span>
      </div>
      <div className="relative py-2">
        <div className="h-1.5 w-full rounded-full bg-linear-to-r from-ubahn-red via-ubahn-gold to-energy-cyan" />
        <div className="-mt-3 flex items-center justify-between">
          {['bg-ubahn-red', 'bg-ubahn-gold', 'bg-ubahn-gold', 'bg-energy-cyan'].map((c, i) => (
            <span key={i} className={`size-4 rounded-full border-2 border-surface ${c}`} />
          ))}
        </div>
        <div className="mt-1 flex">
          <span className="train-route inline-flex items-center gap-1 rounded-full bg-ubahn-gold px-2 py-0.5 font-mono text-mono-sm text-on-gold">
            <TramFront size={14} />
            M.Sc.
          </span>
        </div>
      </div>
      <div className="grid grid-cols-3 text-center font-mono text-mono-sm text-on-surface-variant">
        <span>1. Profile</span>
        <span>2. Shortlist</span>
        <span>3. Checklist</span>
      </div>
    </div>
  );
}

function Ticket({ total }: { total: number | null | 'error' }) {
  return (
    <article className="ticket-float relative flex flex-col gap-6 rounded-xl border border-outline-variant bg-surface-container p-8">
      <div className="h-1.5 rounded-full bg-linear-to-r from-on-surface via-ubahn-red to-ubahn-gold" />
      <header className="border-b border-dashed border-outline-variant pb-4">
        <span className="font-mono text-mono-sm text-energy">YOUR TICKET</span>
        <h2 className="text-headline-md">Master&apos;s in Germany</h2>
      </header>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <span className="eyebrow block">Programs</span>
          <span className="font-headline text-headline-sm tabular-nums" aria-live="polite">
            {total === null ? '…' : total === 'error' ? 'Not loaded' : total}
          </span>
        </div>
        <div>
          <span className="eyebrow block">Subjects</span>
          <span className="font-headline text-headline-sm">CS & Engineering</span>
        </div>
      </div>
      <footer className="flex items-center justify-between border-t border-dashed border-outline-variant pt-4 font-mono text-mono-sm">
        <span className="text-on-surface-variant">SOURCE ON EVERY FACT</span>
        <span className="text-energy">NO GUESSES</span>
      </footer>
    </article>
  );
}

function Feature({
  badge,
  title,
  text,
  to,
  link,
}: {
  badge: ReactNode;
  title: string;
  text: string;
  to: string;
  link: string;
}) {
  return (
    <article className="flex flex-col justify-between gap-6 rounded-xl border border-outline-variant bg-surface-container p-8 transition hover:-translate-y-1 hover:border-ubahn-gold">
      <div className="flex flex-col gap-4">
        <span className="self-start">{badge}</span>
        <h3 className="text-headline-sm">{title}</h3>
        <p className="text-on-surface-variant">{text}</p>
      </div>
      <Link to={to} className="inline-flex items-center gap-1 text-label-lg">
        {link}
        <ArrowRight size={16} aria-hidden />
      </Link>
    </article>
  );
}

function Station({
  n,
  color,
  title,
  children,
}: {
  n: number;
  color: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-4 rounded-xl border border-outline-variant bg-surface-container p-8">
      <div className="flex items-center gap-2" aria-hidden>
        <span
          className={`inline-flex size-9 items-center justify-center rounded-full font-mono text-mono-md text-on-gold ${color}`}
        >
          {n}
        </span>
        <span className={`h-1 flex-1 rounded-full ${color}`} />
      </div>
      <h3 className="text-headline-sm">{title}</h3>
      <p className="text-on-surface-variant">{children}</p>
    </li>
  );
}
