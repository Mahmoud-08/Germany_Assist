import { splitLinks } from '../lib/links';

// Text that may hold web addresses (tips, quotes, notes). Each one becomes a link with a short
// label; the rest of the text is unchanged.
export function LinkedText({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((part, i) =>
        typeof part === 'string' ? (
          part
        ) : (
          <a key={i} href={part.url} target="_blank" rel="noreferrer">
            {part.label}
          </a>
        ),
      )}
    </>
  );
}
