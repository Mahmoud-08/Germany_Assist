// Which stored pages Claude reads for one program. Plain code, no AI.
//
// Start at the program website (depth 0), then the pages it links to (level 1), then the pages
// those link to (level 2): the same two levels GM-30b followed. Most programs reach about 30k
// tokens; a few reach millions of characters (big university sites, long PDFs), so there is a cap.
// A page that does not fit is left out WHOLE (never cut in the middle, which could hide the
// sentence that matters) and listed as skipped, so a gap is visible, not silent.

// About 100k tokens of German or English text. Leaves room in the request and keeps a single
// program's cost bounded (roughly $0.40 of input on Opus 5.5).
export const MAX_INPUT_CHARS = 400_000;

export interface PageCandidate {
  pageId: string;
  versionId: string;
  url: string;
  // 0 = the program website, 1 and 2 = reached by following links (the shortest way).
  level: number;
  // The best link score that led here (scraper/src/pages/links.ts); the website itself has none.
  score: number;
  isPdf: boolean;
  text: string;
}

export interface ChosenPage extends PageCandidate {
  // The short id the model cites: P1, P2, ...
  id: string;
}

export interface SkippedPage {
  pageId: string;
  url: string;
  chars: number;
  // module_handbook (GM-68): a course catalogue, left out as noise (trim.ts).
  reason: 'over_cap' | 'no_text' | 'module_handbook' | 'bot_wall';
}

export interface PageSelection {
  pages: ChosenPage[];
  skipped: SkippedPage[];
  chars: number;
}

// The program website first, then the best-scored links, nearer pages before deeper ones.
function compare(a: PageCandidate, b: PageCandidate): number {
  if ((a.level === 0) !== (b.level === 0)) return a.level === 0 ? -1 : 1;
  if (a.score !== b.score) return b.score - a.score;
  if (a.level !== b.level) return a.level - b.level;
  return a.url.localeCompare(b.url);
}

export function choosePages(
  candidates: PageCandidate[],
  maxChars: number = MAX_INPUT_CHARS,
): PageSelection {
  const pages: ChosenPage[] = [];
  const skipped: SkippedPage[] = [];
  let chars = 0;
  for (const c of [...candidates].sort(compare)) {
    const length = c.text.trim().length;
    if (length === 0) {
      // A scanned PDF (GM-30b keeps it with empty text) or an empty page.
      skipped.push({
        pageId: c.pageId,
        url: c.url,
        chars: 0,
        reason: 'no_text',
      });
    } else if (chars + c.text.length > maxChars) {
      skipped.push({
        pageId: c.pageId,
        url: c.url,
        chars: c.text.length,
        reason: 'over_cap',
      });
    } else {
      chars += c.text.length;
      pages.push({ ...c, id: `P${pages.length + 1}` });
    }
  }
  return { pages, skipped, chars };
}
