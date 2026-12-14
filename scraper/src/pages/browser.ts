import { chromium, type Browser, type BrowserContext } from 'playwright-core';
import { TIMEOUT_MS, USER_AGENT, type FetchLike } from './http.js';

// GM-67: the fallback for pages that only show their text after JavaScript runs (failure
// `needs_browser`). It drives the Chrome that is already installed on this PC (playwright-core,
// channel "chrome"), so there is no extra 150 MB browser download.
//
// It looks like `fetch` from the outside: it returns a Response with the rendered HTML. So the
// fetch job uses it unchanged (robots check, failure classes, text extraction, hash, storing,
// following links), and only the way the bytes are fetched differs.

// Chrome's own user agent with ours added, so a site's logs still show who is reading.
async function userAgent(browser: Browser): Promise<string> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const ua = await page.evaluate(() => navigator.userAgent);
  await context.close();
  return `${ua.replace('HeadlessChrome', 'Chrome')} ${USER_AGENT}`;
}

// A Response whose `url` is where Chrome ended up (Response.url cannot be set in the constructor).
export function renderedResponse(
  body: string | Buffer,
  status: number,
  contentType: string,
  finalUrl: string,
): Response {
  const res = new Response(
    typeof body === 'string' ? body : new Uint8Array(body),
    {
      status,
      headers: { 'content-type': contentType },
    },
  );
  Object.defineProperty(res, 'url', { value: finalUrl });
  return res;
}

// True when the address ends in ".pdf" (before any ?query).
export function looksLikePdf(url: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith('.pdf');
  } catch {
    return false;
  }
}

export interface BrowserFetch {
  fetch: FetchLike;
  close: () => Promise<void>;
}

export async function createBrowserFetch(
  timeoutMs: number = TIMEOUT_MS,
): Promise<BrowserFetch> {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context: BrowserContext = await browser.newContext({
    userAgent: await userAgent(browser),
  });

  const browserFetch = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    // PDFs never go through Chrome: its PDF viewer hands back the viewer, not the file (the first
    // real run stored 9 "Invalid PDF structure" this way). Plain fetch, same headers as always.
    if (looksLikePdf(url)) return fetch(url, init);
    const page = await context.newPage();
    try {
      // "networkidle": wait until the page stopped loading data, so text filled in by
      // JavaScript is there. Some pages never go quiet; then we take what loaded so far.
      const response = await page
        .goto(url, { waitUntil: 'networkidle', timeout: timeoutMs })
        .catch((error: unknown) => {
          // A link that starts a download (a PDF) is not a page: plain fetch reads those.
          if (
            error instanceof Error &&
            /Download is starting/i.test(error.message)
          )
            return 'download' as const;
          if (error instanceof Error && /Timeout/i.test(error.message))
            return 'timeout' as const;
          throw error;
        });
      if (response === 'download') return fetch(url, init);
      if (response === 'timeout' || response === null) {
        const html = await page.content();
        return renderedResponse(
          html,
          200,
          'text/html; charset=utf-8',
          page.url(),
        );
      }
      const type = response.headers()['content-type'] ?? 'text/html';
      // A PDF behind an address that does not say ".pdf": fetch the file itself.
      if (type.toLowerCase().startsWith('application/pdf'))
        return fetch(page.url(), init);
      return renderedResponse(
        await page.content(),
        response.status(),
        'text/html; charset=utf-8',
        page.url(),
      );
    } finally {
      await page.close();
    }
  }) as FetchLike;

  return {
    fetch: browserFetch,
    close: () => browser.close(),
  };
}
