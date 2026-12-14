import type { ContentLink, ContentLinkKind } from '../api/client';
import { formatDate } from '../labels';

// The heading says what kind of links these are. Providers are never a recommendation.
const HEADING: Record<ContentLinkKind, string> = {
  booking: 'Book here',
  official: 'Official pages',
  provider_examples:
    'Examples, not a recommendation. Check that the offer meets the rules above.',
};

export function StepLinks({
  links,
  kind,
}: {
  links: ContentLink[];
  kind?: ContentLinkKind;
}) {
  if (links.length === 0 || !kind) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className="eyebrow">{HEADING[kind]}</p>
      <ul className="tips">
        {links.map((link) => (
          <li key={link.url}>
            <a href={link.url} target="_blank" rel="noreferrer">
              {link.name}
            </a>
            <span className="card-meta">
              {link.checked_at
                ? ` · opened ${formatDate(link.checked_at)}`
                : ' · not opened by us yet'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
