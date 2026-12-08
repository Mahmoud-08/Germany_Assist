import { classifyError, classifyStatus } from './classify.js';
import type { FetchOutcome, PageKind } from './types.js';

export const USER_AGENT = 'GermanyAssist-research/0.1';
// A web page is rarely above 1 MB; 10 MB means something is wrong. A regulation PDF with its
// appendices can really be 10 to 20 MB, so PDFs get a bigger limit.
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_BYTES = 25 * 1024 * 1024;
export const TIMEOUT_MS = 30_000;

export type FetchLike = typeof fetch;

const HTML_TYPES = ['text/html', 'application/xhtml+xml'];
// Some servers send a PDF as a generic download; for those the address has to say ".pdf".
const GENERIC_TYPES = ['application/octet-stream', 'binary/octet-stream'];

// Decides what the bytes are from the content type, with the address as a tiebreaker for generic
// downloads. Returns null for anything we do not read (Word files, archives, images).
export function kindOf(contentType: string, url: string): PageKind | null {
  const type = contentType.toLowerCase();
  if (HTML_TYPES.some((t) => type.startsWith(t))) return 'html';
  if (type.startsWith('application/pdf')) return 'pdf';
  if (GENERIC_TYPES.some((t) => type.startsWith(t))) {
    try {
      if (new URL(url).pathname.toLowerCase().endsWith('.pdf')) return 'pdf';
    } catch {
      return null;
    }
  }
  return null;
}

// Reads the body but stops as soon as it is bigger than the limit, so one huge file cannot fill memory.
async function readCapped(
  res: Response,
  maxBytes: number,
): Promise<Buffer | null> {
  if (!res.body) return Buffer.alloc(0);
  // A reader, not `for await`: while a loop holds the stream, `res.body.cancel()` throws "locked"
  // (that made an oversized file look like a temporary network error and be retried for hours).
  const reader = res.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

// One GET of one page. Never throws: every problem comes back as a classified failure, so the job
// decides what to do about it. Redirects are followed by fetch; `finalUrl` is where we ended up.
export async function fetchPage(
  url: string,
  fetchImpl: FetchLike = fetch,
  timeoutMs: number = TIMEOUT_MS,
): Promise<FetchOutcome> {
  try {
    const res = await fetchImpl(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/pdf;q=0.9,*/*;q=0.5',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const bad = classifyStatus(res.status, res.headers.get('retry-after'));
    if (bad) {
      await res.body?.cancel();
      return { ok: false, ...bad };
    }
    const contentType = res.headers.get('content-type') ?? 'text/html';
    const finalUrl = res.url || url;
    const kind = kindOf(contentType, finalUrl);
    if (!kind) {
      await res.body?.cancel();
      return {
        ok: false,
        failure: 'unsupported_type',
        detail: `content type ${contentType}`,
      };
    }
    const maxBytes = kind === 'pdf' ? MAX_PDF_BYTES : MAX_BYTES;
    const declared = Number(res.headers.get('content-length'));
    if (declared > maxBytes) await res.body?.cancel();
    const body = declared > maxBytes ? null : await readCapped(res, maxBytes);
    if (!body) {
      return {
        ok: false,
        failure: 'too_large',
        detail: `more than ${maxBytes} bytes`,
      };
    }
    return {
      ok: true,
      finalUrl,
      status: res.status,
      contentType,
      kind,
      body,
    };
  } catch (error) {
    return { ok: false, ...classifyError(error) };
  }
}
