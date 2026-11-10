import type { FetchFailure } from './types.js';

// What a person (or a later ticket) does about each kind of failure. A full Record on purpose:
// adding a failure class does not compile until someone writes its next action.
export const NEXT_ACTION: Record<FetchFailure, string> = {
  temporary:
    'Gave up after several tries with growing pauses. Re-run `npm run pages:enqueue -- --retry-failed` later.',
  blocked:
    'The site refuses us (403). Save the page by hand into _inbox/ (manual drop) or ask the university.',
  robots_disallowed:
    "The site's robots.txt forbids this path. Do not fetch; save the page by hand into _inbox/.",
  bad_certificate:
    "The site's HTTPS certificate cannot be verified (expired, self-signed, wrong name, or an intermediate certificate Node does not know). We never switch the check off. Try once with `node --use-system-ca`; if it still fails, save the page by hand into _inbox/.",
  needs_login:
    'The page needs a login (401). Save it by hand into _inbox/ (manual drop).',
  not_found:
    'The address is gone (404/410). Find the new address (site search, the statutes page) and replace the URL.',
  needs_browser:
    'Almost no text came back: the page is probably built by JavaScript. Needs the headless-browser fallback.',
  unsupported_type:
    'Not an HTML page (PDF or other file). Needs the PDF reader, or a manual drop.',
  too_large: 'Larger than 10 MB. Look at it by hand.',
};
