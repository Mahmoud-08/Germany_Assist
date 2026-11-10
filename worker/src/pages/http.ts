import { classifyError, classifyStatus } from './classify.js';
import type { FetchOutcome } from './types.js';

export const USER_AGENT = 'GermanyAssist-research/0.1';
export const MAX_BYTES = 10 * 1024 * 1024;
export const TIMEOUT_MS = 30_000;

export type FetchLike = typeof fetch;

const HTML_TYPES = ['text/html', 'application/xhtml+xml'];

// Reads the body but stops as soon as it is bigger than the limit, so one huge file cannot fill memory.
async function readCapped(res: Response): Promise<Buffer | null> {
  if (!res.body) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.byteLength;
    if (total > MAX_BYTES) {
      await res.body.cancel();
      return null;
    }
    chunks.push(Buffer.from(chunk));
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
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,*/*;q=0.5' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const bad = classifyStatus(res.status, res.headers.get('retry-after'));
    if (bad) {
      await res.body?.cancel();
      return { ok: false, ...bad };
    }
    const contentType = res.headers.get('content-type') ?? 'text/html';
    if (!HTML_TYPES.some((t) => contentType.toLowerCase().startsWith(t))) {
      await res.body?.cancel();
      return {
        ok: false,
        failure: 'unsupported_type',
        detail: `content type ${contentType}`,
      };
    }
    const declared = Number(res.headers.get('content-length'));
    const body = declared > MAX_BYTES ? null : await readCapped(res);
    if (!body) {
      return {
        ok: false,
        failure: 'too_large',
        detail: `more than ${MAX_BYTES} bytes`,
      };
    }
    return {
      ok: true,
      finalUrl: res.url || url,
      status: res.status,
      contentType,
      body,
    };
  } catch (error) {
    return { ok: false, ...classifyError(error) };
  }
}
