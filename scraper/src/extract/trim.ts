// GM-68 (owner, 2026-12-14: "remove all noisy unneeded data"). Plain code, no AI: what of a stored
// page is worth sending to the model. Measured on all stored pages: web pages are 27 MB of text
// (menus and footers are already mostly gone, ~1 MB repeats), PDFs are 39 MB, of which module
// handbooks are 8 MB and study and examination regulations 26 MB. So the noise is in the PDFs:
//
//   - A module handbook lists the program's courses. Nothing in it is an admission rule or an
//     application document: it is left out whole.
//   - A regulation (Prüfungsordnung, Zulassungsordnung...) is split into its sections (§ 1, § 2...,
//     Anlage 1...). Only the sections about admission, language, application, documents,
//     deadlines and fees are kept; exams, retakes, the thesis and grading are dropped.
//
// What is kept is the original text, whole sections, unchanged: a quote from it is still found
// in the stored page (the quote check, run.ts). When a PDF has too few sections to split
// safely, it is kept whole: a missed rule is worse than a few extra tokens.

// A section is worth reading when its TITLE is about admission or application...
const USEFUL_TITLE =
  /(zugang|zulassung|voraussetzung|bewerb|einschreib|immatrikul|sprach|eignung|auswahl|aufnahme|admission|entry|prerequisite|applica|language|unterlagen|documents|frist|deadline|gebühr|beitr[äa]g|\bfees?\b|tuition)/i;
// ...or when its text names something an applicant must have or send. Not "ECTS" or "Nachweis"
// alone: exam sections use those everywhere.
const USEFUL_TEXT =
  /(ielts|toefl|cambridge english|uni-assist|vorpr[üu]fungsdokumentation|\bvpd\b|\baps\b|akademische prüfstelle|\bgre\b|gmat|zugangsvoraussetzung|zulassungsvoraussetzung|admission requirement|entry requirement|bewerbungsfrist|application deadline|motivationsschreiben|letter of motivation|statement of purpose|lebenslauf|curriculum vitae|empfehlungsschreiben|letter of recommendation|sprachnachweis|sprachkenntnisse|language proficiency|berufspraktische|work experience|beglaubigt|certified cop|eignungsfeststellung|aptitude)/i;

// How much of a section is its title: the heading line and the line after it (PDFs often break
// "§ 4" and "Zugangsvoraussetzungen" over two lines).
const titleOf = (section: string) =>
  section.split('\n').slice(0, 2).join(' ').slice(0, 200);
const useful = (section: string) =>
  USEFUL_TITLE.test(titleOf(section)) || USEFUL_TEXT.test(section);

// The first lines of a module handbook: its title says what it is.
const HANDBOOK =
  /(modulhandbuch|modulhandbücher|module ?handbook|modulbeschreibungen|module descriptions|modulkatalog|module catalog(ue)?)/i;

// The title of a regulation: these are never handbooks, whatever else their first page names.
const REGULATION =
  /(satzung|ordnung|\bspo\b|\bapo\b|\bpo\b|regulations?\b|statutes?\b|bekanntmachung|amtliche)/i;

// A section starts at "§ 4", "§4 Zugang", "Section 4", "Article 4", "Anlage 2", "Annex 2", "Appendix 2"
// at the start of a line.
const SECTION_START =
  /^\s*(§\s*\d+[a-z]?\b|(section|article|artikel|anlage|annex|appendix)\s+\d+[a-z]?\b)/i;

// Fewer sections than this: the split is not trusted, the PDF is kept whole.
const MIN_SECTIONS = 4;

// GM-68: some sites (FAU Erlangen and others, 19 sites) answer automated fetches with an anti-bot
// page ("Making sure you're not a bot!", Anubis, Cloudflare). Its text is the wall, not the
// program: sending it wastes a request and stores a run with 0 facts. Short pages only, so a
// real page that merely mentions a captcha is still read.
const BOT_WALL =
  /(making sure you.re not a bot|anubis|just a moment\.\.\.|checking your browser|enable javascript and cookies to continue|verify you are human|attention required!? \| cloudflare)/i;
const BOT_WALL_MAX_CHARS = 3000;

export function isBotWall(text: string): boolean {
  return text.length < BOT_WALL_MAX_CHARS && BOT_WALL.test(text);
}

export type TrimResult =
  | { kind: 'kept'; text: string }
  | {
      kind: 'trimmed';
      text: string;
      sectionsKept: number;
      sectionsDropped: number;
    }
  | { kind: 'dropped'; reason: 'module_handbook' | 'bot_wall' };

export function isModuleHandbook(url: string, text: string): boolean {
  // The title and table of contents are at the top; a regulation that only MENTIONS the handbook
  // further down is not one.
  const head = text.slice(0, 1500);
  return (
    (HANDBOOK.test(head) || HANDBOOK.test(decodeURIComponent(url))) &&
    // A handbook that also carries the admission rules (some do, in their first pages) is read.
    !/(zugangsvoraussetzung|zulassungsvoraussetzung|admission requirement|entry requirement)/i.test(
      head,
    ) &&
    // A regulation that names the handbook near its top is a regulation (GM-68 check: an SPO
    // "Satzung" of a hydrogen master's was taken for a handbook and its admission rules lost).
    !REGULATION.test(head) &&
    !REGULATION.test(decodeURIComponent(url))
  );
}

// Splits a PDF's text into its sections: the part before the first section, then one per heading.
export function splitSections(text: string): string[] {
  const lines = text.split('\n');
  const sections: string[] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (SECTION_START.test(line) && current.length > 0) {
      sections.push(current.join('\n'));
      current = [];
    }
    current.push(line);
  }
  if (current.length > 0) sections.push(current.join('\n'));
  return sections;
}

export function trimPage(page: {
  url: string;
  isPdf: boolean;
  text: string;
}): TrimResult {
  if (isBotWall(page.text)) return { kind: 'dropped', reason: 'bot_wall' };
  if (!page.isPdf) return { kind: 'kept', text: page.text };
  if (isModuleHandbook(page.url, page.text))
    return { kind: 'dropped', reason: 'module_handbook' };

  const sections = splitSections(page.text);
  // The part before § 1 (title, which program, preamble) always stays: it says what the PDF is.
  const [head, ...rest] = sections;
  if (rest.length < MIN_SECTIONS) return { kind: 'kept', text: page.text };
  const kept = rest.filter(useful);
  if (kept.length === rest.length) return { kind: 'kept', text: page.text };
  return {
    kind: 'trimmed',
    // A cut is marked, so the model knows the PDF is not whole.
    text: [head, ...kept].join('\n[… sections on other topics left out …]\n'),
    sectionsKept: kept.length,
    sectionsDropped: rest.length - kept.length,
  };
}
