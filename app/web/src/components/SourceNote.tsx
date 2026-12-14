import type { SourceInfo } from '../api/client';
import { formatDate } from '../labels';
import { linkLabel } from '../lib/links';
import { LinkedText } from './LinkedText';

// Trust rule: every fact shows where it came from. The quote is the exact sentence we read,
// `fetchedAt` is when we read the page (shown as "checked").
export function SourceNote({ source }: { source: SourceInfo }) {
  return (
    <details className="source">
      <summary>Source</summary>
      <blockquote>
        <LinkedText text={source.quote} />
      </blockquote>
      <p>
        <a href={source.url} target="_blank" rel="noreferrer">
          {linkLabel(source.url)}
        </a>
        {' · checked '}
        {formatDate(source.fetchedAt)}
      </p>
    </details>
  );
}
