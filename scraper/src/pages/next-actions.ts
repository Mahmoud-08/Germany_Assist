import type { FetchFailure } from './types.js';

// What a person (or a later ticket) does about each kind of failure. A full Record on purpose:
// adding a failure class does not compile until someone writes its next action.
export const NEXT_ACTION: Record<FetchFailure, string> = {
  temporary:
    'Gave up after several tries with growing pauses. Re-run `npm run pages:enqueue -- --retry-failed`, then `npm run pages:fetch -- --new`.',
  blocked:
    'The site refuses us (403). Save it in your browser into _inbox/drop/ (named by DAAD number or page id), then `npm run pages:drop`.',
  robots_disallowed:
    "The site's robots.txt forbids this path. Do not fetch; save it in your browser into _inbox/drop/ (named by DAAD number or page id), then `npm run pages:drop`.",
  bad_certificate:
    "The site's HTTPS certificate cannot be verified (expired, self-signed, wrong name, or an intermediate certificate Node does not know). We never switch the check off. Try once with `node --use-system-ca`; if it still fails, save it in your browser into _inbox/drop/ (named by DAAD number or page id), then `npm run pages:drop`.",
  needs_login:
    'The page needs a login (401). Save it in your browser into _inbox/drop/ (named by DAAD number or page id), then `npm run pages:drop`.',
  not_found:
    'The address is gone (404/410). Find the new address (site search, the statutes page) and replace the URL.',
  needs_browser:
    'Almost no text came back: the page is probably built by JavaScript. Run `npm run pages:fetch -- --browser` (Chrome); if it still fails, use the manual drop.',
  unsupported_type:
    'Not an HTML page or a PDF (a Word file, an archive, an image). Read it by hand or save the text into _inbox/.',
  too_large:
    'Larger than the size limit (10 MB page, 25 MB PDF). Look at it by hand.',
  pdf_no_text:
    'A scanned PDF: it has no text layer. The file is kept; it needs reading as images (GM-31) or a manual drop of the text.',
  pdf_unreadable:
    'The PDF is encrypted or damaged and could not be opened. Download it by hand and check it, or ask the university for a clean copy.',
};
