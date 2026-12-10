# University-site extraction: what the owner asked for (GM-65 to GM-68)

Collected from the owner's messages on 2026-12-09. Each ticket still starts in plan mode and is built
only after the owner approves its plan.

## Goal
Students must find **all** documents and requirements they need to apply for a program on its page,
nothing missing (DAAD alone misses things), and nothing irrelevant. DAAD is the first layer; the
university's own website and PDFs fill the rest.

## Rules
- Extend the existing scraper (`scraper/src/pages`, `scraper/src/extract`). **Do not re-fetch pages:**
  use Mahmoud's stored pages (dump below).
- Report only what the pages say. Every item: name, short description, required / optional / unknown,
  an exact quote, the source URL, the fetched date. Quotes are checked against the stored text.
- **Items that are not needed are shown, not hidden:** "Not required" (e.g. German level) only when a
  page says so, with its quote. Silence is "Not stated", never "Not required".
- Extracted items are stored as unverified, for the review queue later.
- Free LLM with the owner's own key: no card or billing; keys in `.env` only, in the env validation;
  provider swappable by config.

## What the program page gets
- **Contact links:** Official programme page (`official_url`, from DAAD), University website (from
  DAAD's contact box, `a.c-contact__link`, on 708 of 708 saved pages), Program contact email (DAAD's
  "Email" button, `a.writeEmail` mailto, 673 of 708), Admissions office email (from the university
  pages, with quote; only when a page names one). Nothing guessed.
- **Section "Additional documents (data gotten from the university website)":** a fixed checklist of
  standard items, each Required / Not required / Not stated, plus any extra item the pages name.
  Standard items: degree certificate, transcript, English level, German level, APS, uni-assist / VPD,
  GRE / GMAT, CV, motivation letter, recommendation letters, module descriptions, ECTS / credit rules,
  work experience, aptitude test or interview, application fee, certified copies and translations,
  passport. Order: Required, then Not required, then Not stated (collapsed).
- **Fixed notice in that section (owner's wording):** "Requirements may change. Always confirm with
  the university's official website before applying."
- **Layout:** the program page may be redesigned for the crowded data (e.g. sections or tabs:
  Overview, Requirements, Documents, Deadlines & fees), program page only, same theme. If the page
  already reads well, leave it.

## Tickets
- **GM-65:** restore Mahmoud's page dump (data only); parse the university homepage and the program
  contact email from DAAD; show the contact links.
- **GM-66:** research free LLM APIs from today's official docs (table: provider, model, context,
  RPM/RPD/TPM, card?, JSON mode?, days for 706 programs); primary + fallback; key setup steps;
  provider interface; log the switch from the Claude API in `decisions.md`.
- **GM-67:** wider document list and admissions email in prompt and schema (owner reviews the full
  prompt and schema first); failures CSV (program id, university, URL, reason); manual drop folder
  (blocked page saved as `<program id>.html` or `.pdf`, picked up on the next run); Chrome fallback
  for JavaScript pages; resumable status per program.
- **Also in GM-67 (owner, 2026-12-10): keep the pages and the way to them, for future programs.**
  Already stored: every page's original file and text with fetch time and hash (`page_version`,
  old versions kept), every link followed with its text and score (`page_link`), how deep each
  page is (`page.depth`), and which page versions each extraction read
  (`extraction.page_version_ids`). New DAAD programs get the same fetch through `daad:check`, then
  `pages:enqueue`. To add: a `pages:trail` command that writes each program's path in plain words
  (website, then the link text clicked, then the page or PDF reached) to a file, and a documented
  backup of the page tables (data-only dump to Drive after each fetch run, never git).
- **GM-68:** storage read path and the UI section; pilot on 10 programs (statuses, JSON, page
  screenshots, checked by hand against the real university pages); the full 706 only after the
  owner's OK, then a summary of succeeded, failed by reason, and what needs manual help.

## Waiting on Mahmoud
- `pg_dump` (data only) of `page`, `page_version`, `page_link`, saved as `_inbox/pages.dump`
  (ignored by git; never commit it). Pages link to programs by URL, so it restores cleanly.
- `_inbox/daad_eng_cs_filter_tree.json` (needed by `npm run daad:check`).
