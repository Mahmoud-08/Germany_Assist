import type { ContentSource } from '../api/client';
import { formatDate } from '../labels';
import { linkLabel } from '../lib/links';
import { LinkedText } from './LinkedText';

// Same job as SourceNote, for checklist content (steps and documents). "first-hand" is not a
// URL: it means the owner's own experience, so we print it as text and never as a link.
export function ContentSourceNote({
  source,
  verified,
}: {
  source: ContentSource;
  verified?: boolean; // left out for documents: they have no verified date
}) {
  const isLink = source.url.startsWith('http');
  return (
    <details className="source">
      <summary>Source</summary>
      {/* Trust rule: only an official page makes a step "verified". */}
      {verified !== undefined && (
        <p>
          {verified
            ? 'Confirmed by an official page.'
            : 'Not confirmed by an official page yet.'}
        </p>
      )}
      {/* dir=auto: some quotes are Arabic and read right to left. */}
      <blockquote dir="auto">
        <LinkedText text={source.quote} />
      </blockquote>
      <p>
        {isLink ? (
          <a href={source.url} target="_blank" rel="noreferrer">
            {linkLabel(source.url)}
          </a>
        ) : (
          'First-hand experience'
        )}
        {' · checked '}
        {formatDate(source.checked_at)}
      </p>
    </details>
  );
}
