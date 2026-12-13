import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';
import { useShortlist } from '../lib/shortlist';

// The checklist belongs to an account (GM-42), so logged out there is nothing to save to: the
// button becomes a link to the login page that brings you back to this program afterwards.
export function ShortlistButton({ programId }: { programId: string }) {
  const auth = useAuth();
  const shortlist = useShortlist();
  const location = useLocation();
  const [full, setFull] = useState(false);
  const inList = shortlist.has(programId);

  if (auth.status === 'loading') return null; // not known yet: no flash of the wrong button
  if (auth.status === 'out') {
    return (
      <Link
        to="/login"
        state={{ from: location.pathname + location.search }}
        className="inline-flex items-center gap-1"
      >
        <Bookmark size={16} aria-hidden />
        Log in to save to your checklist
      </Link>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-pressed={inList}
        // Wait until the saved list is here: before that, `inList` would say "not saved" for
        // a program that is.
        disabled={shortlist.status !== 'ready'}
        className={inList ? 'border-ubahn-gold' : undefined}
        onClick={() => {
          setFull(false);
          if (inList) shortlist.remove(programId);
          else setFull(!shortlist.add(programId));
        }}
      >
        {inList ? (
          <BookmarkCheck size={16} aria-hidden className="text-ubahn-gold" />
        ) : (
          <Bookmark size={16} aria-hidden />
        )}
        {inList ? 'Remove from checklist' : 'Add to checklist'}
      </button>
      {full && (
        <span role="alert" className="text-body-sm text-error">
          Your list is full (20 programs).
        </span>
      )}
      {shortlist.error && (
        <span role="alert" className="text-body-sm text-error">
          Not saved: {shortlist.error}
        </span>
      )}
    </span>
  );
}
