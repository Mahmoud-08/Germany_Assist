import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useState } from 'react';
import { useShortlist } from '../lib/shortlist';

export function ShortlistButton({ programId }: { programId: string }) {
  const shortlist = useShortlist();
  const [full, setFull] = useState(false);
  const inList = shortlist.has(programId);

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-pressed={inList}
        className={inList ? 'border-ubahn-gold' : undefined}
        onClick={() => {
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
    </span>
  );
}
