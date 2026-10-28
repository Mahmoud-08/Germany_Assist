import { useState } from 'react';
import { useShortlist } from '../lib/shortlist';

export function ShortlistButton({ programId }: { programId: string }) {
  const shortlist = useShortlist();
  const [full, setFull] = useState(false);
  const inList = shortlist.has(programId);

  return (
    <>
      <button
        type="button"
        aria-pressed={inList}
        onClick={() => {
          if (inList) shortlist.remove(programId);
          else setFull(!shortlist.add(programId));
        }}
      >
        {inList ? 'Remove from checklist' : 'Add to checklist'}
      </button>
      {full && <span role="alert"> Your list is full (20 programs).</span>}
    </>
  );
}
