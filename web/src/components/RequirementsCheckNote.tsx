import { formatDate } from '../labels';

// Trust rule: say what was read. With a date, the full requirement list was read, so a
// requirement it does not mention is "not required". Without one, only the DAAD summary was read,
// and anything it does not state stays "Not known yet".
export function RequirementsCheckNote({
  checkedAt,
  sources,
}: {
  checkedAt: string | null;
  sources: string[];
}) {
  if (!checkedAt) {
    return (
      <p className="card-meta">
        Only the DAAD summary has been read, so requirements it does not list
        are not known yet.
      </p>
    );
  }
  return (
    <p className="card-meta">
      Full requirements read on {formatDate(checkedAt)}, so anything they do
      not list is not required. Read:{' '}
      {sources.map((url, i) => (
        <span key={url}>
          {i > 0 && ', '}
          <a href={url} target="_blank" rel="noreferrer">
            {hostOf(url)}
          </a>
        </span>
      ))}
    </p>
  );
}

// "www.example.org/rules.pdf" is easier to read than a long URL, and two pages on one site stay
// apart. The full address is the link target.
function hostOf(url: string): string {
  try {
    const { hostname, pathname } = new URL(url);
    const text = `${hostname}${pathname === '/' ? '' : pathname}`;
    return text.length > 50 ? `${text.slice(0, 49)}…` : text;
  } catch {
    return url;
  }
}
