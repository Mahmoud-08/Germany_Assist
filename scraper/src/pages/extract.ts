import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';

export interface PageLink {
  href: string;
  label: string;
}

export interface ExtractedPage {
  title: string | null;
  text: string;
  links: PageLink[];
}

const MAX_LINKS = 500;
// Below this many characters a page counts as "no text": the main block is not trusted, and the job
// treats the whole page as probably built by JavaScript.
export const MIN_TEXT_CHARS = 200;

// Parts of a page that are not its content. Removing them also removes most of what changes
// between two loads of the same page (scripts with tokens, cookie banners), so the hash stays calm.
const NOISE =
  'script, style, noscript, svg, iframe, nav, header, footer, aside, form';
const BLOCKS =
  'p, div, li, ul, ol, tr, table, section, article, h1, h2, h3, h4, h5, h6, dt, dd, blockquote, pre';

function visibleText(root: ReturnType<cheerio.CheerioAPI>) {
  root.find('br').replaceWith('\n');
  root.find(BLOCKS).append('\n');
  return root
    .text()
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

function collectLinks($: cheerio.CheerioAPI, baseUrl: string): PageLink[] {
  const seen = new Set<string>();
  const links: PageLink[] = [];
  $('a[href]').each((_, el) => {
    if (links.length >= MAX_LINKS) return;
    let url: URL;
    try {
      url = new URL($(el).attr('href')!, baseUrl);
    } catch {
      return;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    url.hash = '';
    const href = url.toString();
    if (seen.has(href)) return;
    seen.add(href);
    links.push({
      href,
      // The label is the link's visible text; an icon inside it (svg with a <style>) is not text.
      label: $(el)
        .clone()
        .find('svg, style, script')
        .remove()
        .end()
        .text()
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200),
    });
  });
  return links;
}

// Reads an HTML page into plain text: the title, the main content with one line per block, and
// every http(s) link (resolved against the page address, without #fragments, no duplicates).
export function extractPage(html: string, baseUrl: string): ExtractedPage {
  const $ = cheerio.load(html);
  const title = $('title').first().text().replace(/\s+/g, ' ').trim() || null;
  const links = collectLinks($, baseUrl);

  $(NOISE).remove();
  const main = $('main, [role="main"], article').first();
  const mainText = main.length ? visibleText(main) : '';
  // A page without a <main> (or with a tiny one) falls back to the whole body.
  const text =
    mainText.length >= MIN_TEXT_CHARS ? mainText : visibleText($('body'));
  return { title, text, links };
}

// The fingerprint of a page's text. Same text, same hash; one changed word, a different hash.
export function contentHash(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}
