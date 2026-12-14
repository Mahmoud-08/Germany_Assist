import { contentHash, extractPage, MIN_TEXT_CHARS } from './extract.js';
import { followLinks } from './follow.js';
import { extractPdf, pdfTextLength } from './pdf.js';
import type { PageRow, PageStore } from './store.js';

// GM-67: the manual drop. When a page cannot be fetched (robots.txt, a login, a site that refuses
// us), a person opens it in their own browser, saves it into _inbox/drop/ and runs
// `npm run pages:drop`. The file is stored exactly like a fetched page (text, links, hash, the
// original bytes), with origin "manual" so everyone can see a person supplied it.
//
// File names:
//   8977.html, 8977.pdf          the website of the program with DAAD number 8977 (or its program id)
//   <page id>.html / .pdf        any other page, by the page id in failures.csv (e.g. a blocked PDF)

export type DropKind = 'html' | 'pdf';

export interface DropName {
  ref: string;
  kind: DropKind;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// "8977.html" -> { ref: '8977', kind: 'html' }. Null for anything else (a note, a .docx...).
export function parseDropName(fileName: string): DropName | null {
  const m = /^(.+)\.(html?|pdf)$/i.exec(fileName.trim());
  if (!m) return null;
  const ref = m[1];
  if (!/^\d+$/.test(ref) && !UUID.test(ref)) return null;
  return { ref, kind: m[2].toLowerCase() === 'pdf' ? 'pdf' : 'html' };
}

export type DropOutcome =
  | {
      ok: true;
      page: PageRow;
      isNew: boolean;
      chars: number;
      linksFound: number;
    }
  | { ok: false; reason: string };

export type DropStore = Pick<
  PageStore,
  | 'getById'
  | 'programWebsitePage'
  | 'saveVersion'
  | 'ensureLinkedPages'
  | 'addLinks'
>;

// Which page row a file is for. A UUID can be a page id or a program id: page first.
async function targetPage(
  store: DropStore,
  ref: string,
): Promise<PageRow | null> {
  if (UUID.test(ref)) {
    const page = await store.getById(ref);
    if (page) return page;
  }
  return store.programWebsitePage(ref);
}

export async function storeDrop(
  store: DropStore,
  name: DropName,
  body: Buffer,
): Promise<DropOutcome> {
  const page = await targetPage(store, name.ref);
  if (!page)
    return {
      ok: false,
      reason: `no program or page "${name.ref}" (or the program has no website)`,
    };

  if (name.kind === 'pdf') {
    const pdf = await extractPdf(body);
    if (!pdf.ok)
      return { ok: false, reason: `PDF not readable: ${pdf.detail}` };
    const chars = pdfTextLength(pdf.text);
    if (chars < MIN_TEXT_CHARS)
      return {
        ok: false,
        reason: `PDF has only ${chars} characters of text (a scan?)`,
      };
    const isNew = await store.saveVersion(page.id, {
      contentHash: contentHash(pdf.text),
      title: null,
      text: pdf.text,
      links: [],
      contentType: 'application/pdf',
      httpStatus: 200,
      rawBody: body,
      finalUrl: page.url,
      origin: 'manual',
    });
    return { ok: true, page, isNew, chars, linksFound: 0 };
  }

  const extracted = extractPage(body.toString('utf-8'), page.url);
  if (extracted.text.length < MIN_TEXT_CHARS)
    return {
      ok: false,
      reason: `only ${extracted.text.length} characters of text: save the page after it has fully loaded ("Save as", "Webpage, complete")`,
    };
  const isNew = await store.saveVersion(page.id, {
    contentHash: contentHash(extracted.text),
    title: extracted.title,
    text: extracted.text,
    links: extracted.links,
    contentType: 'text/html; charset=utf-8',
    httpStatus: 200,
    rawBody: body,
    finalUrl: page.url,
    origin: 'manual',
  });
  // Its requirement links become page rows ("queued"); `pages:fetch -- --new` fetches them.
  const followed = await followLinks(
    { store, enqueue: () => Promise.resolve() },
    page,
    extracted.links,
  );
  return {
    ok: true,
    page,
    isNew,
    chars: extracted.text.length,
    linksFound: followed.chosen,
  };
}
