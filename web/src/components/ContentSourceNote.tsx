import type { ContentSource } from '../api/client';
import { formatDate } from '../labels';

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
      <blockquote>{source.quote}</blockquote>
      <p>
        {isLink ? (
          <a href={source.url} target="_blank" rel="noreferrer">
            {source.url}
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
