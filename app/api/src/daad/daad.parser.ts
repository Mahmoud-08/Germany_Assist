// Reads ONE saved DAAD detail page (GM-28b) and returns plain facts. A pure function: no network, no
// database, no AI. The pages are regular (the same labelled fields on every page), so plain code
// is enough; free text we cannot read safely (grade limits, GRE, degree fields) is left unknown.
//
// Trust rules this file keeps:
//  - every fact carries a short quote, at most MAX_QUOTE characters, copied from the page;
//  - the quote is checked against the page text: a quote that is not on the page is dropped and
//    the fact with it (reported in `problems`), never stored;
//  - a wording we do not recognise becomes `unknown` and a `problems` entry, never a guess.
import * as cheerio from 'cheerio';

export const MAX_QUOTE = 300;

export type Group = 'eu' | 'non_eu' | 'all';
export type Route = 'uni_assist' | 'direct' | 'unknown';
export type Status = 'yes' | 'no' | 'unknown';

export interface ParsedFee {
  kind: 'tuition' | 'semester_contribution';
  status: Status;
  applicantGroup: Group;
  amount?: string;
  currency?: string;
  isApproximate: boolean;
  per?: 'semester';
  quote: string;
}

export interface ParsedRequirement {
  type:
    | 'english_level'
    | 'german_level'
    | 'academic_background'
    | 'gpa'
    | 'gre'
    // Only from a reading of the admission text (GM-28e), never from the parser itself.
    | 'admission_test';
  status: Status;
  isCheckable: boolean;
  value?: Record<string, unknown>;
  quote: string;
}

export interface ParsedDeadline {
  intake: 'winter' | 'summer';
  applicantGroup: Group;
  opensMonth?: number;
  opensDay?: number;
  closesMonth?: number;
  closesDay?: number;
  applicationRoute: Route;
  applicationUrl?: string;
  quote: string;
}

export interface ParsedProgram {
  name: string;
  universityName: string;
  universityCity: string | null;
  edition: string | null;
  degreeType: string;
  teachingLanguages: string[];
  studyModes: string[];
  startTerms: string[];
  durationSemesters: number | null;
  officialUrl: string | null;
  // The university's own homepage (GM-65): the contact box links the university's name to it.
  universityWebsite: string | null;
  // Display-only details (JSONB). GM-65 adds `contactEmail`, the program's contact address.
  extra: Record<string, unknown>;
  // The quote that backs the program record itself: its teaching language, as the page says it.
  // null = not found on the page, so the program cannot be stored with a source.
  quote: string | null;
  fees: ParsedFee[];
  requirements: ParsedRequirement[];
  deadlines: ParsedDeadline[];
  // The "Academic admission requirements" text as plain text, or null if the page has none. A
  // reading of it (GM-28e, daad.reading.ts) is tied to this exact text by its hash.
  admissionText: string | null;
  // Things the parser could not read or had to drop. The importer writes them to the report.
  problems: string[];
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

// A quote is a piece of the page text, so it can only be cut, never reworded. Cut at the last
// sentence end that fits, else at a word.
export function shorten(text: string, max = MAX_QUOTE): string {
  const t = norm(text);
  if (t.length <= max) return t;
  const head = t.slice(0, max);
  const sentence = Math.max(
    head.lastIndexOf('. '),
    head.lastIndexOf('! '),
    head.lastIndexOf('? '),
  );
  if (sentence > 40) return head.slice(0, sentence + 1);
  const space = head.lastIndexOf(' ');
  return (space > 0 ? head.slice(0, space) : head).trim();
}

// Like shorten, but the quote must contain `needle` (the amount or keyword the fact is about): when
// the start of the text is cut before it, take a window of text around it instead.
export function shortenAround(text: string, needle: string): string {
  const t = norm(text);
  const head = shorten(t);
  const at = t.indexOf(needle);
  if (head.includes(needle) || at < 0) return head;
  let start = Math.max(0, at - 120);
  let end = Math.min(t.length, at + needle.length + 120);
  if (start > 0) {
    const space = t.indexOf(' ', start);
    if (space >= 0 && space < at) start = space + 1;
  }
  if (end < t.length) {
    const space = t.lastIndexOf(' ', end);
    if (space > at + needle.length) end = space;
  }
  return t.slice(start, end).trim();
}

// One labelled field of the page ("Degree", "Tuition fees per semester"...) as plain strings.
interface Field {
  text: string;
  html: string;
  items: string[];
  links: string[];
}

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const DATE_RE = new RegExp(
  `(\\d{1,2})\\.?\\s+(${MONTHS.join('|')})(?:\\s+(\\d{4}))?`,
  'gi',
);

// "all countries" is everyone. "EU countries" and "non-EU countries" together are everyone too.
// Extra countries named after the group (Switzerland, United Kingdom, Iceland...) do not change
// which side of the EU line Egypt is on, so they are ignored.
export function groupOf(text: string): Group | null {
  if (/all countries/i.test(text)) return 'all';
  const nonEu = /non-EU/i.test(text);
  const eu = /\bEU\b/.test(text.replace(/non-EU/gi, ''));
  if (nonEu && eu) return 'all';
  if (nonEu) return 'non_eu';
  if (eu) return 'eu';
  return null;
}

// "4,500" -> "4500", "391.80" -> "391.80". The pages are English, so a comma groups thousands.
function amountOf(raw: string): string | null {
  const n = Number(raw.replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? String(n) : null;
}

export function parseDaadPage(html: string, pageUrl: string): ParsedProgram {
  const $ = cheerio.load(html);
  const problems: string[] = [];
  // <br> is a line break: make it a space so words never glue together, in the quotes and in the
  // page text they are checked against.
  $('br').replaceWith(' ');
  const pageText = norm($('body').text());

  // A quote must be found on the page (see the top of the file).
  const cite = (text: string, what: string, around?: string): string | null => {
    const quote = around ? shortenAround(text, around) : shorten(text);
    if (quote.length === 0 || !pageText.includes(quote)) {
      problems.push(`quote not found on the page: ${what}`);
      return null;
    }
    return quote;
  };

  // ---- the labelled fields ------------------------------------------------------------------
  const fields = new Map<string, Field>();
  $('dt.c-description-list__content').each((_, dt) => {
    const label = norm($(dt).text());
    const dd = $(dt).next('dd');
    if (!label || dd.length === 0 || fields.has(label)) return; // first one wins
    fields.set(label, {
      text: norm(dd.text()),
      html: dd.html() ?? '',
      items: dd
        .find('li')
        .map((__, li) => norm($(li).text()))
        .get(),
      links: dd
        .find('a[href]')
        .map((__, a) => $(a).attr('href') ?? '')
        .get(),
    });
  });
  const field = (label: string) => fields.get(label);

  // ---- the program itself -------------------------------------------------------------------
  const name = norm($('h2.c-detail-header__title span').first().text());
  const subtitle = $('h3.c-detail-header__subtitle').first();
  const city = norm(subtitle.find('.c-detail-header__info').text())
    .replace(/^•\s*/, '')
    .trim();
  subtitle.find('.c-detail-header__info').remove();
  const universityName = norm(subtitle.text());
  if (!name) problems.push('program name not found');
  if (!universityName) problems.push('university name not found');

  const edition =
    pageText.match(/International Programmes (\d{4}\/\d{4})/)?.[1] ?? null;

  const degree = field('Degree');
  const degreeType = degree
    ? degree.items.length > 0
      ? degree.items.join(' / ')
      : degree.text
    : "Master's degree";

  const teaching = field('Teaching language');
  const teachingLanguages = teaching?.items ?? [];
  const programQuote = teaching
    ? cite(`Teaching language ${teaching.text}`, 'program (teaching language)')
    : null;
  if (!teaching) problems.push('no "Teaching language" field');
  const studyModes = (field('Full-time / part-time')?.items ?? []).flatMap(
    (i) =>
      /^full-time/i.test(i)
        ? ['full_time']
        : /^part-time/i.test(i)
          ? ['part_time']
          : [],
  );
  const beginning = field('Beginning')?.text ?? '';
  const startTerms = [
    ...(/winter/i.test(beginning) ? ['winter'] : []),
    ...(/summer/i.test(beginning) ? ['summer'] : []),
  ];
  // Several lengths ("3 semesters, 6 semesters") are not one number: left empty, not guessed.
  const durationSemesters = Number(
    field('Programme duration')?.text.match(/^(\d+) semesters?$/)?.[1],
  );

  // The first contact "Web:" link is the program's own website.
  const officialUrl =
    $('dt.c-contact__web + dd a[href^="http"]').first().attr('href') ?? null;

  const yesNo = (label: string) => {
    const t = field(label)?.text;
    return t === 'Yes' ? true : t === 'No' ? false : undefined;
  };
  const extra: Record<string, unknown> = {};
  for (const [key, label] of [
    ['combinedMasterPhd', "Combined Master's degree / PhD programme"],
    ['jointDegree', 'Joint degree / double degree programme'],
    [
      'integratedGermanCourses',
      'Course-specific, integrated German language courses',
    ],
  ] as const) {
    const value = yesNo(label);
    if (value !== undefined) extra[key] = value;
  }

  // GM-65: the contact box. The university's name links to its homepage; the "Course website" and
  // "Email" buttons carry the same class, so only a link that is not a button counts.
  const universityWebsite =
    $('a.c-contact__link:not(.btn)[href^="http"]').first().attr('href') ?? null;
  // The "Email" button hides the program's contact address in a mailto link. Kept only when it is
  // one plain address: nothing is guessed, and a missing button means no email at all.
  const contactEmail = (
    $('a.writeEmail[href^="mailto:"]').first().attr('href') ?? ''
  )
    .slice('mailto:'.length)
    .trim();
  if (/^[^@\s?,;]+@[^@\s?,;]+\.[a-z]{2,}$/i.test(contactEmail))
    extra.contactEmail = contactEmail;

  // ---- fees ---------------------------------------------------------------------------------
  const fees: ParsedFee[] = [];

  const tuition = field('Tuition fees per semester');
  if (tuition) {
    const label = 'Tuition fees per semester';
    const unknownFee = (why: string) => {
      const quote = cite(`${label} ${tuition.text}`, `tuition (${why})`);
      if (quote)
        fees.push({
          kind: 'tuition',
          status: 'unknown',
          applicantGroup: 'all',
          isApproximate: false,
          per: 'semester',
          quote,
        });
    };
    if (/^none$/i.test(tuition.text)) {
      const quote = cite(`${label} ${tuition.text}`, 'tuition none');
      if (quote)
        fees.push({
          kind: 'tuition',
          status: 'no',
          applicantGroup: 'all',
          isApproximate: false,
          per: 'semester',
          quote,
        });
    } else if (/^vari/i.test(tuition.text)) {
      unknownFee('varied'); // "Varied" is a real answer: pay what the university says, not "none"
    } else {
      const separator = 'The following tuition fees apply for applicants from:';
      const blocks = tuition.text.split(separator).slice(1);
      let read = 0;
      for (const block of blocks) {
        const group = groupOf(block.split(/\d/)[0]);
        const amount = block.match(/(\d[\d.,]*)\s*EUR/i);
        // "0 EUR" is a real answer for that group: no tuition.
        const isZero =
          amount !== null && Number(amount[1].replace(/,/g, '')) === 0;
        const value = amount && !isZero ? amountOf(amount[1]) : null;
        const quote = cite(`${separator}${block}`, 'tuition amount');
        if (!group || (!value && !isZero) || !quote) {
          problems.push(`tuition block not read: ${shorten(block, 80)}`);
          continue;
        }
        fees.push({
          kind: 'tuition',
          status: isZero ? 'no' : 'yes',
          applicantGroup: group,
          ...(value && { amount: value, currency: 'EUR' }),
          isApproximate: /approx|about|circa/i.test(block),
          per: 'semester',
          quote,
        });
        read++;
      }
      if (read === 0) {
        problems.push(
          `tuition wording not recognised: ${shorten(tuition.text, 80)}`,
        );
        unknownFee('wording not recognised');
      }
    }
  }

  const contribution = field('Semester contribution');
  if (contribution && contribution.text) {
    const label = 'Semester contribution';
    const text = contribution.text;
    const amounts = new Set(
      [
        ...text.matchAll(
          /(\d[\d.,]*)\s?(?:EUR|€|Euro)|(?:EUR|€)\s?(\d[\d.,]*)/gi,
        ),
      ]
        .map((m) => amountOf(m[1] ?? m[2]))
        .filter((a): a is string => a !== null),
    );
    // The quote must show the amount, which may sit after the first 300 characters.
    const firstAmount = text.match(
      /\d[\d.,]*\s?(?:EUR|€|Euro)|(?:EUR|€)\s?\d[\d.,]*/i,
    )?.[0];
    const quote = cite(
      `${label} ${text}`,
      'semester contribution',
      firstAmount,
    );
    if (quote) {
      const base = {
        kind: 'semester_contribution' as const,
        applicantGroup: 'all' as const,
        isApproximate: /approx|about|circa|\bca\./i.test(text),
        quote,
      };
      if (/^none\.?$/i.test(text)) {
        fees.push({ ...base, status: 'no' });
      } else if (amounts.size === 0) {
        // "Included in tuition fees", "see our website"...: no amount to store
        fees.push({ ...base, status: 'unknown' });
      } else if (amounts.size === 1) {
        // Only a per-semester amount is stored as one; a per-year or unclear one stays unknown.
        const perSemester =
          /semester/i.test(text) && !/\b(year|annual)/i.test(text);
        fees.push(
          perSemester
            ? {
                ...base,
                status: 'yes',
                amount: [...amounts][0],
                currency: 'EUR',
                per: 'semester',
              }
            : { ...base, status: 'unknown' },
        );
      } else {
        // Several amounts (parts of the fee, or different groups): charged, no single amount
        fees.push({ ...base, status: 'yes', currency: 'EUR' });
      }
    }
  }

  // ---- requirements -------------------------------------------------------------------------
  const requirements: ParsedRequirement[] = [];

  const language = (
    type: 'english_level' | 'german_level',
    label: string,
  ): void => {
    const f = field(label);
    if (!f) return;
    const quote = cite(`${label} ${f.text}`, label);
    if (!quote) return;
    const text = f.text;
    const row = (
      status: Status,
      isCheckable: boolean,
      value?: Record<string, unknown>,
    ) => requirements.push({ type, status, isCheckable, value, quote });

    if (/^No minimum language level required/i.test(text)) {
      // "(proficiency assessment via test ...)" means a level is checked, just without a level
      // named: not "none".
      if (/\(.*\)/.test(text)) row('yes', false);
      else row('no', true);
      return;
    }
    const level = text.match(/^([ABC][12])\s+required(\/recommended)?/i);
    if (!level) {
      problems.push(`${label}: wording not recognised: ${shorten(text, 80)}`);
      row('unknown', false);
      return;
    }
    const cefr = level[1].toUpperCase();
    // "recommended", a placement test or no proof: the level is not a plain certificate rule, so
    // the matching engine must not fail a student on it.
    if (
      level[2] ||
      /placement test|interview|no proof required/i.test(text) ||
      !/official language certificate/i.test(text)
    ) {
      row('yes', false, { cefr });
      return;
    }
    // The certificate list ("e.g." = examples). Section scores follow their test as sub-items.
    const accepted: Array<Record<string, unknown>> = [];
    for (const item of f.items) {
      const section = item.match(
        /^(Reading|Listening|Speaking|Writing):\s*([\d.]+)$/i,
      );
      const last = accepted[accepted.length - 1];
      if (section && last) {
        const sections = (last.sections ?? {}) as Record<string, number>;
        sections[section[1].toLowerCase()] = Number(section[2]);
        last.sections = sections;
        continue;
      }
      const colon = item.lastIndexOf(': ');
      if (colon < 0) {
        accepted.push({ test: item });
        continue;
      }
      const test = item.slice(0, colon);
      const rest = item.slice(colon + 2);
      accepted.push(
        /^[\d.]+$/.test(rest)
          ? { test, overall: Number(rest) }
          : { test, level: rest },
      );
    }
    row('yes', true, accepted.length > 0 ? { cefr, accepted } : { cefr });
  };
  language('english_level', 'English language skills');
  language('german_level', 'German language skills');

  const admission = field('Academic admission requirements');
  if (admission && admission.text) {
    const quote = cite(admission.text, 'academic admission requirements');
    if (quote) {
      requirements.push({
        type: 'academic_background',
        status: 'yes',
        isCheckable: false,
        quote,
      });
    }
    // GRE and grade limits sit in free text. We do not read them (GM-31), but we say that the
    // page mentions them, so the app never claims "the program does not state this".
    const sentences = admission.text.split(/(?<=[.!?])\s+/);
    for (const [type, pattern] of [
      ['gre', /\bGRE\b/],
      ['gpa', /\b(grade|grades|GPA|average)\b/i],
    ] as const) {
      const sentence = sentences.find((s) => pattern.test(s));
      if (!sentence) continue;
      const mention = cite(
        sentence,
        `${type} mention`,
        sentence.match(pattern)?.[0],
      );
      if (mention) {
        requirements.push({
          type,
          status: 'unknown',
          isCheckable: false,
          value: { mentionedOnPage: true },
          quote: mention,
        });
      }
    }
  }

  // ---- how to apply and deadlines -----------------------------------------------------------
  const submit = field('Submit application via');
  const submitText = submit?.text ?? '';
  const usesUniAssist =
    /uni-assist/i.test(submitText) ||
    (submit?.links ?? []).some((l) => /uni-assist/i.test(l));
  const httpLinks = (submit?.links ?? []).filter((l) => /^https?:/i.test(l));
  // "E-mail" with no website and no uni-assist: the student writes to the university directly.
  const route: Route = usesUniAssist
    ? 'uni_assist'
    : /e-mail/i.test(submitText) &&
        !/website/i.test(submitText) &&
        httpLinks.length === 0
      ? 'direct'
      : 'unknown';
  const applicationUrl =
    httpLinks.find((l) => /uni-assist/i.test(l)) ?? httpLinks[0];

  const deadlines: ParsedDeadline[] = [];
  const periods = field('Application periods');
  const terms = (startTerms.length > 0 ? startTerms : ['winter']) as Array<
    'winter' | 'summer'
  >;
  // No dates were read: one row per start term, so the route and the link still reach the student.
  const dateless = (
    group: Group,
    intakes: Array<'winter' | 'summer'>,
    text: string,
    what: string,
    url?: string,
  ) => {
    const quote = cite(text, what);
    if (!quote) return;
    for (const intake of intakes) {
      deadlines.push({
        intake,
        applicantGroup: group,
        applicationRoute: route,
        applicationUrl: url ?? applicationUrl,
        quote,
      });
    }
  };

  if (periods) {
    const segments = periods.html
      .split(/<hr\s*\/?>/i)
      .map((s) => norm(cheerio.load(`<div>${s}</div>`)('div').text()))
      .filter(Boolean);
    for (const segment of segments) {
      if (/no deadline/i.test(segment)) continue; // "no deadline listed": nothing to store
      const head = segment.match(
        /^The following is valid for applicants from:\s*(.*)$/i,
      );
      if (!head) {
        dateless(
          groupOf(segment) ?? 'all',
          terms,
          segment,
          'deadline (free text)',
          periods.links[0],
        );
        continue;
      }
      const rest = head[1];
      const semester = rest.match(/For the (winter|summer) semester\s*:?/i);
      const dates = [...rest.matchAll(DATE_RE)];
      const until = rest.search(/\buntil\b/i);
      const cut = Math.min(
        semester?.index ?? Infinity,
        dates[0]?.index ?? Infinity,
        until >= 0 ? until : Infinity,
      );
      const group = groupOf(cut === Infinity ? rest : rest.slice(0, cut));
      const intake = semester?.[1].toLowerCase() as
        'winter' | 'summer' | undefined;
      const month = (m: RegExpMatchArray) =>
        MONTHS.indexOf(m[2].toLowerCase()) + 1;

      let window: Partial<ParsedDeadline> | null = null;
      if (dates.length === 2 && until < 0) {
        window = {
          opensMonth: month(dates[0]),
          opensDay: Number(dates[0][1]),
          closesMonth: month(dates[1]),
          closesDay: Number(dates[1][1]),
        };
      } else if (dates.length === 1 && until >= 0) {
        window = {
          closesMonth: month(dates[0]),
          closesDay: Number(dates[0][1]),
        };
      }
      const quote = cite(segment, 'deadline');
      if (group && intake && window && quote) {
        deadlines.push({
          intake,
          applicantGroup: group,
          ...window,
          applicationRoute: route,
          applicationUrl,
          quote,
        });
      } else {
        // A shape we do not read (a single date, no semester...): keep the quote, no dates.
        dateless(
          group ?? 'all',
          intake ? [intake] : terms,
          segment,
          'deadline (unread shape)',
        );
      }
    }
  }
  // No deadline row but a way to apply: keep that, so the checklist knows the route.
  if (deadlines.length === 0 && (route !== 'unknown' || applicationUrl)) {
    dateless(
      'all',
      terms,
      `Submit application via ${submitText}`,
      'application route',
    );
  }

  return {
    name,
    universityName,
    universityCity: city || null,
    edition,
    degreeType,
    teachingLanguages,
    studyModes,
    startTerms,
    durationSemesters: Number.isInteger(durationSemesters)
      ? durationSemesters
      : null,
    officialUrl,
    universityWebsite,
    extra,
    quote: programQuote,
    fees,
    requirements,
    deadlines,
    admissionText: admission?.text || null,
    problems: problems.map((p) => `${pageUrl}: ${p}`),
  };
}
