// Web addresses on screen (GM-65): always a link, never the raw "https://..." text.

export type TextPart = string | { url: string; label: string };

// A short name for a link: the site, and whether it is a PDF. The full address is the link target.
export function linkLabel(url: string): string {
  try {
    const { hostname, pathname } = new URL(url);
    const host = hostname.replace(/^www\d*\./, '');
    const onMaps =
      host === 'maps.app.goo.gl' ||
      (host === 'google.com' && pathname.startsWith('/maps'));
    if (onMaps) return 'Google Maps';
    return pathname.toLowerCase().endsWith('.pdf') ? `${host} (PDF)` : host;
  } catch {
    return url;
  }
}

// Labels for a list of links: two pages on one site get a number, so they stay apart.
export function linkLabels(urls: string[]): string[] {
  const seen = new Map<string, number>();
  return urls.map((url) => {
    const label = linkLabel(url);
    const n = (seen.get(label) ?? 0) + 1;
    seen.set(label, n);
    return n > 1 ? `${label} ${n}` : label;
  });
}

// "https://..." and "www..." addresses, and bare ones like anabin.kmk.org. The lookbehind keeps
// email addresses as plain text.
const ADDRESS =
  /(?:[Hh]ttps?:\/\/|(?<![\w@./-])www\.)[^\s<>"“”]+|(?<![\w@./-])(?:[a-z0-9-]+\.)+(?:org|com|de|eg|net|edu|info|io|eu)(?![\w-]|\.\w)(?:\/[^\s<>"“”]*)?/g;

// The full stop or bracket after an address belongs to the sentence, not to the address.
function trimEnd(address: string): string {
  let end = address.length;
  while (end > 0) {
    const last = address[end - 1];
    const rest = address.slice(0, end);
    const unopened =
      last === ')' && rest.split(')').length > rest.split('(').length;
    if (!unopened && !".,;:!?'،؛]".includes(last)) break;
    end -= 1;
  }
  return address.slice(0, end);
}

export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(ADDRESS)) {
    const address = trimEnd(match[0]);
    const url = /^https?:\/\//i.test(address) ? address : `https://${address}`;
    if (match.index > from) parts.push(text.slice(from, match.index));
    parts.push({ url, label: linkLabel(url) });
    from = match.index + address.length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}
