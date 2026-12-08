import type { PgBoss } from 'pg-boss';

// The queue name and job payload of the page fetcher, shared by the job and by whatever puts pages
// on the queue (the `pages:enqueue` command, the job itself when it re-queues a page).
export const FETCH_PAGE_QUEUE = 'fetch-page';

export interface FetchPagePayload {
  url: string;
}

// Puts one page on the queue. Two settings do the heavy lifting:
// - singletonKey = the URL, with the queue policy "short": a page that is already waiting is not
//   queued a second time (send returns null), so running enqueue twice is harmless.
// - group = the website, so the worker can limit itself to one request at a time per site.
// `delaySeconds` holds the job back (used for "try again in 10 minutes").
export async function enqueuePage(
  boss: Pick<PgBoss, 'send'>,
  page: { url: string; host: string },
  delaySeconds = 0,
): Promise<boolean> {
  const payload: FetchPagePayload = { url: page.url };
  const id = await boss.send(FETCH_PAGE_QUEUE, payload, {
    singletonKey: page.url,
    group: { id: page.host },
    ...(delaySeconds > 0 ? { startAfter: delaySeconds } : {}),
  });
  return id !== null;
}
