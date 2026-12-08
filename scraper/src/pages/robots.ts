import robotsParserModule from 'robots-parser';
import { classifyError } from './classify.js';
import { USER_AGENT, type FetchLike } from './http.js';
import { FailureError } from './types.js';

interface Robot {
  isAllowed(url: string, userAgent?: string): boolean | undefined;
}

// robots-parser is an old CommonJS package whose typings do not fit NodeNext imports: under Node
// the default import is the function itself, so we describe it by hand here.
const robotsParser = robotsParserModule as unknown as (
  robotsUrl: string,
  robotsTxt: string,
) => Robot;

// Reads each site's robots.txt once and answers "may we fetch this URL?". A missing robots.txt
// (any 4xx) means everything is allowed. If the file exists but we cannot read it right now (5xx,
// network), we do not guess: the job treats it as a temporary failure and tries again later.
export function createRobotsChecker(
  fetchImpl: FetchLike = fetch,
  userAgent: string = USER_AGENT,
) {
  const cache = new Map<string, Promise<Robot | null>>();

  async function load(origin: string): Promise<Robot | null> {
    const robotsUrl = `${origin}/robots.txt`;
    let res: Response;
    try {
      res = await fetchImpl(robotsUrl, {
        headers: { 'User-Agent': userAgent },
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      throw new FailureError(classifyError(error));
    }
    if (res.status >= 500) {
      await res.body?.cancel();
      throw new FailureError({
        failure: 'temporary',
        detail: `robots.txt answered HTTP ${res.status}`,
      });
    }
    if (res.status >= 400) {
      await res.body?.cancel();
      return null;
    }
    return robotsParser(robotsUrl, await res.text());
  }

  return {
    async isAllowed(url: string): Promise<boolean> {
      const origin = new URL(url).origin;
      let pending = cache.get(origin);
      if (!pending) {
        pending = load(origin);
        cache.set(origin, pending);
        // A failed read is not remembered, so the next job tries again.
        pending.catch(() => cache.delete(origin));
      }
      const robot = await pending;
      return robot ? robot.isAllowed(url, userAgent) !== false : true;
    },
  };
}

export type RobotsChecker = ReturnType<typeof createRobotsChecker>;
