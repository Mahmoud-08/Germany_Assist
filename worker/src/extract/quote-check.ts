import { PAGE_BREAK } from '../pages/pdf.js';

// Is this quote really on the page? Plain code, no AI: the model's quote must be found in the
// stored text of the page it names. A fact whose quote is not found is dropped, because a quote
// we cannot find may be invented, and a fact without a real source is never stored.
//
// Letter by letter, except for differences that do not change the words:
//   - Unicode forms (NFKC), typographic quotes and dashes, soft hyphens;
//   - spaces and line breaks (any run of them counts as one space);
//   - a word broken at a line end in a PDF (GM-30b): the stored text keeps "Gemeinsa-" and "men"
//     on two lines. The quote may join them ("Gemeinsamen") or keep a real hyphen
//     ("Master-Studiengang"); both are accepted. We cannot tell the two cases apart, so we try both.

function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/­/g, '')
    .replace(/[‘’‚‛′´`]/g, "'")
    .replace(/[“”„‟″«»]/g, '"')
    .replace(/[‐‑‒–—―−]/g, '-');
}

const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();

// The forms of a text a quote may be compared with.
function variants(text: string): string[] {
  const t = normalize(text).replaceAll(PAGE_BREAK, '\n');
  const lineEndHyphen = /-[ \t]*\n\s*/g;
  return [
    collapse(t),
    collapse(t.replace(lineEndHyphen, '')),
    collapse(t.replace(lineEndHyphen, '-')),
  ];
}

export interface QuoteMatch {
  found: boolean;
  // For a PDF: the 1-based page the quote is on (null when it runs across a page break).
  pdfPage: number | null;
}

export function findQuote(
  quote: string,
  text: string,
  isPdf: boolean,
): QuoteMatch {
  const q = collapse(normalize(quote));
  if (q.length === 0) return { found: false, pdfPage: null };
  const contains = (t: string) => variants(t).some((v) => v.includes(q));

  if (isPdf) {
    const pages = text.split(PAGE_BREAK);
    const index = pages.findIndex(contains);
    if (index >= 0) return { found: true, pdfPage: index + 1 };
  }
  return { found: contains(text), pdfPage: null };
}
