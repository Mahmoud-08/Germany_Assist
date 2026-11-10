import type { PageLink } from './extract.js';

// Which links on a page lead to requirement text (admission page, regulations, language rules)?
// Plain code, no AI. The two lists below are the whole judgement: change them here, run
// `npm run pages:follow -- --dry-run` and read what it would pick.

export interface ChosenLink {
  href: string;
  label: string;
  score: number;
  // Which keywords matched, for the dry run; not stored.
  matched: string[];
}

interface Keyword {
  // Written in plain ASCII, lower case: "pruefungsordnung" also matches "Prüfungsordnung" because the
  // text is normalised the same way (ü becomes ue, ß becomes ss).
  word: string;
  weight: number;
  // Short words (spo, news) must stand alone; longer ones also match inside a word
  // ("zulassung" finds "Zulassungsordnung").
  whole?: boolean;
}

// What the link text or address says about requirements. Strong = a regulation, medium = an
// admission or language page, weak = a hint that needs another hint to count.
export const POSITIVE: Keyword[] = [
  { word: 'pruefungsordnung', weight: 3 },
  { word: 'studienordnung', weight: 3 },
  { word: 'zulassungsordnung', weight: 3 },
  { word: 'zulassungssatzung', weight: 3 },
  { word: 'immatrikulationsordnung', weight: 3 },
  { word: 'satzung', weight: 3 },
  { word: 'rahmenordnung', weight: 3 },
  { word: 'spo', weight: 3, whole: true },
  { word: 'aspo', weight: 3, whole: true },
  { word: 'examination regulations', weight: 3 },
  { word: 'study and examination', weight: 3 },
  { word: 'admission regulations', weight: 3 },
  { word: 'admission requirements', weight: 3 },
  { word: 'zulassungsvoraussetzung', weight: 3 },
  { word: 'eignungsfeststellung', weight: 3 },
  { word: 'eignungsverfahren', weight: 3 },
  { word: 'zulassung', weight: 2 },
  { word: 'admission', weight: 2 },
  { word: 'bewerbung', weight: 2 },
  { word: 'application', weight: 2 },
  { word: 'voraussetzung', weight: 2 },
  { word: 'requirement', weight: 2 },
  { word: 'eignung', weight: 2 },
  { word: 'sprachnachweis', weight: 2 },
  { word: 'language requirement', weight: 2 },
  { word: 'language certificate', weight: 2 },
  { word: 'international applicant', weight: 2 },
  { word: 'internationale bewerber', weight: 2 },
  { word: 'uni assist', weight: 2 },
  { word: 'apply', weight: 2, whole: true },
  { word: 'enrol', weight: 1 },
  { word: 'immatrikulation', weight: 1 },
  { word: 'sprachkenntnis', weight: 1 },
  { word: 'proficiency', weight: 1 },
  { word: 'language', weight: 1 },
];

// A link that matches any of these is never followed, whatever else it says. The module handbook
// is the big one: it often has "SPO" in its file name but holds course descriptions, not admission rules.
export const NEGATIVE: Keyword[] = [
  { word: 'modulhandbuch', weight: 0 },
  { word: 'module handbook', weight: 0 },
  { word: 'modulkatalog', weight: 0 },
  { word: 'module catalog', weight: 0 },
  { word: 'vorlesungsverzeichnis', weight: 0 },
  { word: 'flyer', weight: 0 },
  { word: 'brochure', weight: 0 },
  { word: 'broschuere', weight: 0 },
  { word: 'impressum', weight: 0 },
  { word: 'imprint', weight: 0 },
  { word: 'datenschutz', weight: 0 },
  { word: 'privacy', weight: 0 },
  { word: 'login', weight: 0, whole: true },
  { word: 'calendar', weight: 0 },
  { word: 'kalender', weight: 0 },
  { word: 'stundenplan', weight: 0 },
  { word: 'timetable', weight: 0 },
  { word: 'newsletter', weight: 0 },
  { word: 'news', weight: 0, whole: true },
  { word: 'sitemap', weight: 0 },
  // Found in the first dry run on real pages: living, exam timetables and expired regulations.
  { word: 'housing', weight: 0 },
  { word: 'accommodation', weight: 0 },
  { word: 'wohnen', weight: 0 },
  { word: 'pruefungsplan', weight: 0 },
  { word: 'examination plan', weight: 0 },
  { word: 'ausgelaufen', weight: 0 },
  { word: 'auslauf', weight: 0 },
  { word: 'archiv', weight: 0 },
  { word: 'expired', weight: 0 },
];

// A link needs at least this much to be followed: one medium keyword, or two weak ones.
const MIN_SCORE = 2;
export const MAX_LINKS_PER_PAGE = 12;

// Files we cannot read (and would only waste a request on).
const SKIP_EXTENSIONS =
  /\.(jpe?g|png|gif|svg|webp|ico|zip|rar|7z|gz|docx?|xlsx?|pptx?|odt|ods|mp[34]|avi|mov|ics|css|js)$/i;

const UMLAUTS: [RegExp, string][] = [
  [/ä/g, 'ae'],
  [/ö/g, 'oe'],
  [/ü/g, 'ue'],
  [/ß/g, 'ss'],
];

// Lower case, umlauts spelled out, every run of other characters one space, so "MHBuch_M-Res_SPO_2024"
// becomes " mhbuch m res spo 2024 " and "spo" stands alone.
function normalise(text: string): string {
  let t = text.toLowerCase();
  for (const [from, to] of UMLAUTS) t = t.replace(from, to);
  return ` ${t.replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

function matches(text: string, k: Keyword): boolean {
  return text.includes(k.whole ? ` ${k.word} ` : k.word);
}

// The part of a host that identifies the university: the last two labels (hs-heilbronn.de for
// cdn.hs-heilbronn.de). Right for .de, .com and .org, which is every host we have; it would be
// wrong for suffixes like co.uk. An IP address or a single-word host (localhost) only matches itself.
export function registrableDomain(hostname: string): string {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (/^[\d.]+$/.test(host) || host.includes(':')) return host;
  const labels = host.split('.');
  if (labels.length <= 2) return host;
  return labels.slice(-2).join('.');
}

const ALWAYS_ALLOWED_DOMAINS = new Set(['uni-assist.de']);

function sameSite(from: URL, to: URL): boolean {
  const target = registrableDomain(to.hostname);
  return (
    target === registrableDomain(from.hostname) ||
    ALWAYS_ALLOWED_DOMAINS.has(target)
  );
}

function readable(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

// Scores one link. Returns null when it should not be followed.
export function scoreLink(link: PageLink, pageUrl: string): ChosenLink | null {
  let from: URL;
  let to: URL;
  try {
    from = new URL(pageUrl);
    to = new URL(link.href);
  } catch {
    return null;
  }
  if (to.protocol !== 'http:' && to.protocol !== 'https:') return null;
  if (!sameSite(from, to)) return null;
  const path = readable(to.pathname);
  if (SKIP_EXTENSIONS.test(path)) return null;
  to.hash = '';
  from.hash = '';
  if (to.toString() === from.toString()) return null;

  const text = normalise(`${link.label} ${path}`);
  if (NEGATIVE.some((k) => matches(text, k))) return null;
  // We only cover Master's programs. A Bachelor page is dropped, unless the same link also says
  // Master ("Master: Bachelor degree requirements" is about our programs).
  const bachelorish = text.includes('bachelor') || text.includes(' bsc ');
  const masterish = text.includes('master') || text.includes(' msc ');
  if (bachelorish && !masterish) return null;

  const matched = POSITIVE.filter((k) => matches(text, k));
  let score = matched.reduce((sum, k) => sum + k.weight, 0);
  // Many matches on one link are the same hint repeated; the top is enough to rank by.
  score = Math.min(score, 9);
  if (score < MIN_SCORE) return null;
  // A PDF with a keyword in its name is very likely the regulation itself.
  if (/\.pdf$/i.test(path)) score += 1;

  return {
    href: to.toString(),
    label: link.label,
    score,
    matched: matched.map((k) => k.word),
  };
}

// Picks the links worth following from one page: scored, best first, PDFs before pages at the same
// score, at most `max`. Same input, same output (ties are broken by address).
export function selectLinks(
  links: PageLink[],
  pageUrl: string,
  max: number = MAX_LINKS_PER_PAGE,
): ChosenLink[] {
  const chosen = new Map<string, ChosenLink>();
  for (const link of links) {
    const scored = scoreLink(link, pageUrl);
    if (scored && !chosen.has(scored.href)) chosen.set(scored.href, scored);
  }
  const isPdf = (l: ChosenLink) => /\.pdf(\?|$)/i.test(l.href);
  return [...chosen.values()]
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(isPdf(b)) - Number(isPdf(a)) ||
        a.href.localeCompare(b.href),
    )
    .slice(0, max);
}
