# Progress

Last updated: 2026-10-30 (GM-24 coded, not committed)

## GM-24 Grade converter (branch `feat/gm-24-grade-converter`, cut from main; not committed yet)
- Percentage grading removed on request: systems are GPA out of 4.0 and German only.
- `convertToGermanGrade` (modified Bavarian formula, truncated to 1 decimal) in `api/src/profile/grade-conversion.ts`; `POST /profile/german-grade`; `minPassGrade` in the profile (the lowest passing mark: required for GPA out of 4.0, rejected for the German scale, no defaults). The Grades screen has a pass-mark field and a note with the converted grade and the disclaimer; the Review screen shows the same note.
- 137 API unit tests, 12 profile e2e tests, 31 web tests pass; lint and build pass. Driven in real Chrome (2026-10-30, headless script in the scratchpad, not committed, 14 checks pass): dropdown has no percentage, pass mark required for GPA and hidden for German, note shows 2.5 / 1.0 / below-pass-mark, Next blocked without a pass mark, switching system clears it, review screen, save and refresh, old percentage profile shows as unanswered. Owner still to repeat it by hand (steps in the chat).
- **Open, owner:** check the formula against the KMK text; Egyptian pass marks per faculty (we hold none: the student enters it); whether other grading scales exist (percentage was removed; only 4.0 and German remain).
- Not done: using the converted grade in matching (GM-25), per-university conversion tables, saving the converted grade.

## GM-23b Egyptian universities list (branch `feat/gm-23b-egypt-universities`, cut from the GM-23 branch)
- `api/content/universities.yaml` (92 universities, generated once from the latest CSV, each with a source and checked date 2026-10-30). Loader and schema read it; `GET /profile/options` sends key and names only; `university` in the profile must be a listed key or `other`; `POST /checklist` takes `profile.university` and the service looks up the anabin rating. Step a3 has `when.required_if_anabin_status: [h_minus]`. The form has a dropdown; the checklist page sends the saved key; the badge on conditional steps says why.
- 122 API unit tests, 30 web tests and 37 e2e tests pass; lint and build pass; `npm run import:content` ran twice with no duplicates. Driven in real Chrome (2026-10-30, script in the scratchpad, not committed): dropdown, Arabic names, old free-text cleared, ZAB step for an H-, H+, other and no profile, step a1 text. A browser test in the repo is a possible small ticket.
- **Open, owner:** look at the form and checklist in the browser; confirm what anabin's H +/- means; check Capital University's Arabic name; 7 H- entries and a few others have no Arabic name or English name (fallback is the transliterated name). Re-check the list each autumn.
- Not done: hint with the anabin name to type (kept out of the form; step a1 explains anabin), stamp steps from the list (not wanted).

## Handoff (kept for reference; the ticket above is coded)
- **Goal:** replace the free-text `university` in the profile with a dropdown from a checked list, and use each university's anabin status in the backend (never shown as a dataset) so the checklist can mark the ZAB step conditional.
- **Sources (all in `_inbox/`, gitignored, never commit):** `anabin_egypt_institutions.csv` (287 rows: 31 state H+, 31 private, 19 community, 181 private institutes, 10 H-, rest military and others; English names only, no Arabic column) and the six saved ministry pages (public, private, techno, ahlya, foreign branches, academy; Arabic names, decree numbers, no English). Ministry source pages: mohesr.gov.eg, `index.php?option=com_sppagebuilder&view=page&id=` 102 government (28), 111 private (37), 189 technological (11), 171 ahliya (30 named, 2 unnamed), 172 foreign branches (14), 188 academies.
- **Decisions made:** anabin is the base list (it decides recognition); one ticket (data, API, dropdown, checklist wiring as the last step); status stays backend-only; every entry carries a source and a checked date; YAML loaded at startup, no DB table.
- **Decided 2026-10-30 (owner gave the call to Claude): drop the 181 institutes.** List only universities (about 90 to 130), not the 181 institutes. "Other" means unknown status, so the student sees the normal anabin check steps, not a "not in anabin, ZAB required" message. Institutes were first planned in, then dropped to keep the list small and fresh.
- **Do not match Arabic names by hand:** ask the owner to re-export anabin with its Arabic name column (the anabin results page shows it). The ministry pages then only check completeness and give the kind (ahliya, technological, foreign branch).
- **Findings:** 27 of the ministry's 28 government universities match an anabin state university by name; Helwan appears in anabin as "Capital University" (probably the new name, unconfirmed). Al-Azhar, Egypt-Japan University and New Cairo Technological University are state H+ in anabin but not on the ministry government page. Ministry universities missing from anabin entirely would get status "not in anabin" (ZAB statement needed per the guide).
- **Rules from the owner:** H- = anabin comment "Private institutions not recognized by the Egyptian Supreme Council. It is not possible to evaluate degrees from these institutions." German universities do require the ZAB statement (first-hand; send a program-site quote when seen). Skip the ZAB email. Terms of anabin still unread by us; the owner's view is that backend use is fine.
- **New export (2026-10-30, owner): `_inbox/anabin_egypt_institutions (latest).csv`**, 92 universities only (31 state, 31 private, 19 community, 10 not recognised, 1 special status). Columns: transliterated_name, english_name, arabic_name, german_name, location, institution_type_english, institution_type_german, status, detail_page_url, homepage. Checked: 92 rows, 10 columns each, statuses agree with the first CSV. Arabic name missing on 15 rows (7 H- academies have none on anabin; Ain Shams and Capital University to be filled from the ministry government page; Banha and Zagazig National, Senghor, Egypt-Japan University left blank). **detail_page_url is empty for every row: anabin shows each institution in a pop-up on https://anabin.kmk.org/db/institutionen, so a link can only go to the search page and the step should show the transliterated name to type.** Homepage column: 6 empty, one is an email address (Akadimiyya sayns), one text differs from its link by a letter: do not use it. French and Russian names exist on anabin but have no column.
- **Helwan = Capital University:** anabin's list cell for Capital University carries the extra line "Djami'at hulwan / جامعة حلوان", so record Capital University as formerly Helwan University (source: anabin).
- **Institutes (181):** dropped (decided 2026-10-30). The data stays in `_inbox/anabin_egypt_institutions.csv` if they come back.
- **Needs aliases / formerly names** (renames like Helwan to Capital) and a re-check habit (each autumn). Saved profiles keep the university key.
- **Still open (owner, later):** degree and field lists review, Arabic review of all `ar:` blocks, GM-23 PR (push and merge).

## anabin steps (content, same working tree as GM-23, not committed; own branch and number still to assign)
- New phase 5 "Check your university" in `steps.yaml`: a1 check the university's status in anabin, a2 check the degree is listed and rated "Corresponds", a3 ZAB statement only if needed (EUR 208, 3 months). New document `anabin_printouts`. All with Arabic drafts. `npm run import:content` ran twice (18 steps, 19 documents, no duplicates); 110 API tests pass.
- **Open, owner:** read the English and the Arabic; confirm from a German university or uni-assist page whether admission asks for the same proof; the H- meaning is still unknown.
- Limit: a3 shows as required to everyone, with the "only if" text, until the student's anabin result or the universities list gives the engine a fact to use.
- Not done: the universities dropdown from the anabin CSV and ministry pages (planned), per-degree lists, anabin status in the backend.

## GM-23 Intake form (branch `feat/gm-23-intake-form`, cut from the GM-22 branch; not committed yet)
- `/profile`: 4 question steps (education, grades, languages, plans) and a review screen. Save calls `POST /profile/validate`, and only a profile the API accepts is stored in localStorage (`ga.profile`), so it survives a refresh. Degree and field are dropdowns from `GET /profile/options` (see decisions). Six answers are required (degree, field, university, graduation status, grading system, grade; the API enforces it, 20 profile unit tests and 5 e2e tests pass); everything else is optional and an empty one is sent as nothing. `lib/profile.ts` holds the store and the form/API conversions, with 9 new tests (28 web tests pass), lint and build pass.
- Checked in the browser by the owner (2026-10-29): bad grades are stopped on Next. Next now asks the API per screen (the 400 answer also carries `fields`, messages grouped by field).
- Not done: using the profile in the checklist, grade conversion (GM-24), a link to the profile from the checklist page.

## GM-22 Profile model and intake DTO (branch `feat/gm-22-profile-model`, cut from main; not committed yet)
- `POST /profile/validate` in `api/src/profile/`: `ProfileBody` DTO (all fields optional, given fields must be valid), rules in `profile.rules.ts`. Nothing is stored. No migration; ERD v0.8 documents the `certificates` and `grading_system` shape.
- 107 API unit tests pass (18 new), 4 new e2e tests pass (ran only the profile spec), lint and build pass.
- **Open, owner to verify:** test score scales (IELTS, TOEFL iBT, TestDaF, DSH) against official sites; whether Egyptian faculties use other grading systems than percentage and 4.0.
- Not done: the form (GM-23), grade conversion (GM-24), using the profile in the checklist.

## GM-21 Checklist UI (branch `feat/gm-21-checklist-ui`, cut from the GM-20 branch, pushed; PR and merge after GM-20)
- `/checklist` page: steps grouped by phase, each expandable (where, cost, time, warnings, tips, source), then documents. "Add to checklist" button on program cards and the detail page, a "Checklist (n)" link. The shortlist is kept in localStorage. No university selector (changed 2026-10-28): both stamp steps show, marked "Depends on your university". Final decision (2026-10-28): we do not classify Egyptian universities, so the student checks which stamp their own university offers.
- 19 web tests pass (9 new), lint and build pass. Checked against the running API: the answer matches the types, a stale id gives 404, the CORS preflight for POST passes. Checked in the browser by the owner (2026-10-28).
- **Deferred to a later UI ticket, when there is a real flow:** plain-words summary per step and phase, "If your university is public / private" wording on the two stamp steps, the phase name "Documents from your university" (wrong for the high-school certificate; proposal "Your Egyptian papers"), and documents grouped by phase. A finished version of all of these (a public `/guide` page, `GET /guide`, summaries with an Arabic draft) is saved in `git stash` ("GM-21 guide page (undo)"); reuse it rather than rewriting it.
- Not done: Arabic switch and RTL, saving to the database (GM-42), progress ticks (GM-43), timeline (GM-44). Open: private graduates may need a Ministry of Higher Education equivalence certificate (unverified, not a step yet).

## GM-20 Checklist API (branch `feat/gm-20-checklist-api`, cut from the GM-19 branch; needs commit, PR and merge after GM-19)
- `POST /checklist` in `api/src/checklist/`: body `{ profile?, programIds }`, answer `{ programs, steps, documents, notes }`. `program-facts.ts` turns a program row into route and requiresLanguageTest; the service calls `buildChecklist` with the YAML content (loaded once at startup). Bad body gives 400, unknown program id 404.
- 89 API unit tests pass (14 new), 27 e2e tests pass (7 new), lint and build pass. `npm run import:content` ran twice with no duplicates; `details.when` is on 6 steps (closes the GM-19 open item).
- Not done: the UI (GM-21). The shortlist still comes from the client (profiles are GM-22). `documentKeys` per program stays empty (no data).

## GM-19 Checklist engine (branch `feat/gm-19-checklist-engine`, cut from the GM-18b branch; needs commit, PR and merge after 18b)
- `buildChecklist` in `api/src/checklist/`: a pure function (profile + shortlisted programs + content in, ordered steps and de-duplicated documents out). Steps get a structured `when` in `steps.yaml` (university_kind, route, language_test), stored in `details.when`, no migration. Unknown university kind shows both stamp steps as `conditional`.
- 75 API tests pass (26 new: ordering, depends_on_any, multiple programs, shared documents, real content), lint and build pass. **Not run:** `npm run import:content` twice (Docker was off); check that `details.when` lands on the six steps.
- Not done: the API (GM-20). The caller must turn a program into route (Egyptian deadline row) and requiresLanguageTest (English or German level not "no"). VPD and certified copies show as "check this program" because no program data exists. Direct-route programs get a note, no steps.

## GM-18b Arabic content (branch `feat/gm-18b-arabic-content`, cut from the GM-18 branch; needs commit, PR and merge after GM-18)
- All 15 steps and 18 documents now have an `ar:` block in the YAML (title or name, notes, tips, warnings, phase, applies_to, and `where_ar` for places). New migration `20261026231401_arabic_content` (`Step.where_ar`, `Document.details`), ERD v0.7. The importer rejects Arabic tips or warnings whose count differs from the English ones.
- 49 API tests pass (4 new), lint and build pass, import ran twice with no duplicates, spot-checked in the database.
- **Arabic is a Claude draft.** Open: owner reads every `ar:` block as a native reader and fixes wording. Then commit, push, PR.
- Not done here: API endpoints and the language switch in the web app (GM-19 and later).

## GM-18 Seed Egypt content (branch `feat/gm-18-egypt-content`, cut from the GM-17 branch; needs commit, PR and merge after GM-17)
- Content now: 15 steps and 18 documents. Added 7 visa documents, 2 steps (language test links, certified copies by post, the second first-hand) and warnings or tips on s1, s5, u2 and h1. `npm run import:content` synced twice with no duplicates; 45 API tests pass.
- Board target of 30 to 50 not reached on purpose (see `docs/decisions.md`). First-hand items still have no `verified_at`.
- Open: owner reads the new YAML, clicks the three unopened language-test links, then commit, push, PR.

## GM-17 Content as code (branch `feat/gm-17-content-as-code`, cut from the GM-16 branch; needs PR and merge after GM-16)
- Egypt steps (13) and documents (11) from GM-16 are now in `api/content/steps.yaml` and `documents.yaml`, each with a source. `npm run import:content` validates the files (zod plus cross-checks), then syncs the database by `key` in one transaction. `seed.ts` calls it too. New migration `20261027120000_step_document_key` (hand-written, adds `key` to Step and Document). ERD v0.6.
- 45 API unit tests pass (9 new), lint and build pass. Checked by hand: migration applied with no drift, import, edit / re-import / delete / run-twice, `npm run seed`, and the 20 e2e tests pass. Still open: the Arabic version of the content (own ticket, see memory note), PR and merge.
- Heads-up: this branch changes `schema.prisma` and `seed.ts`, as do the 13b to 15 branches. Expect small merge conflicts.

## GM-16 Egypt process research (branch `docs/gm-16-egypt-process`, needs push, PR and merge)
- Batch 1 (committed): the attestation chain with sources, official fees (EUR 31 + EUR 5 per document) and a draft anabin/ZAB section.
- Batch 2: added uni-assist and VPD (two paths, EUR 75 + EUR 30 per course, 4 to 6 weeks), the visa (Cairo embassy sheet 02/2025: legalization needed, EUR 75 = EGP 4,410 plus EGP 1,470 TLScontact fee, 4 to 5 weeks or longer), the blocked account (992 EUR per month, 11,904 per year; Fintiba fees 159 + 9.90 from a 2017 article), health insurance (visa rules, statutory only after enrolment, DAAD under-30 rate), language test links (IDP verified, three not opened), and the owner's first-hand answers.
- Scope: the guide ends at the visa and the flight. Post-admission (GM-46) is out for now.
- Still unknown, on purpose (list in `docs/egypt-process.md`, "Still unknown"): stamp, ministry and translator fees, days for legalization, Egypt and H+/-, visa insurance prices, per-program items (certified copies by post, VPD, language pattern).
- Embassy PDFs and saved pages are in `_inbox/` (not committed).

## Done on branch `feat/gm-15-tests-ci` (cut from the GM-14 branch; needs a CI run, PR and merge after 14)
- GM-15 First tests and CI: web gets Vitest (`npm test` in `web/`, 10 tests: `egyptianDeadlines` and the date helpers in `labels.ts`). CI now runs `npm test` in both the api job (36 unit tests, no database) and the web job. e2e tests stay local. Web lint and build pass. **Not yet seen:** the green CI run on GitHub.
- Correction: the API has 36 unit tests, not 38 as written under GM-13b.

## Done on branch `feat/gm-14-program-detail` (cut from `feat/gm-13b-filters-v2`; needs browser check, PR and merge after 13b)
- GM-14 Program detail page: `/programs/:id` shows overview, **admission test** (test / no test / not known yet, date or "not published"), other requirements, fees, and deadlines for Egyptian applicants (`non_eu` row, else `all`). Every fact has a collapsible source (quote, URL, date checked). Loading, error with Retry, and not-found states. No API change. Web lint and build pass; **not yet looked at in the browser**. The 13b migration was already applied and the seed is current. No web tests until GM-15: `egyptianDeadlines` (`web/src/lib/`) is the first thing to test there.

## Done on branch `feat/gm-13b-filters-v2` (includes the GM-13 branch; needs migration run, manual check, PR and merge)
- GM-13b Filters v2: three-way language, repeatable intake, topic tree (`category`, `specialties`), institution type, search, sort, `GET /programs/filters` with counts, filter chips, admission test tag. 38 API unit tests pass. **Not yet run:** the migration `20261025130000_topic_tree_admission_test` (needs Docker: `npx prisma migrate dev` in `api/`, then `npm run seed`), the e2e tests, and a look in the browser.- Open: owner reviews the CS specialty grouping in `api/src/programs/taxonomy.ts`, and which engineering areas to keep.

## Done on branch `feat/gm-13-program-list` (needs manual check, PR and merge)
- GM-13 Program list page: `/` shows program cards with field, language and intake filters, paging, loading, error (with Retry) and empty states. Filters live in the URL. `react-router` added. Lint and build pass; not yet checked in the browser (Docker was off), and there are no web tests until GM-15.
- Fixed the "same moment" comment in `programs.service.ts` (read committed).

## Done (merged to main)
- GM-12 Programs API: `GET /programs` (filters `field`, `language`, `intake`, paging) and `GET /programs/:id` with sources on every fact. PrismaService in Nest, `DATABASE_URL` validated, `prisma generate` in CI, shared `app.setup.ts`. 21 unit tests and 17 e2e tests pass locally. Details in `api/README.md` (PR #12)
- GM-11 seed script: 5 real DAAD programs, every fact with its own source quote (PR #11)
- GM-01 repo and structure, GM-02 one-page spec
- GM-04 NestJS API scaffold: `/health`, env validation at startup, global ValidationPipe (PR #2)
- GM-05 React scaffold (PR #3), GM-07 CI (PR #4), GM-06 ERD v0.3 (PR #5)
- GM-03 local database: Docker Compose, `pgvector/pgvector:0.8.7-pg17-trixie` on port 5433, `scripts/db-reset.ps1` (PR #6)
- GM-08 Prisma 7.10.1 (pinned) with the whole ERD modelled: 3 migrations in `api/prisma/migrations/` (PR #7 and a follow-up making `Program.daad_ref` unique)

## Next
**Target shape (decided 2026-10-29, see decisions):** a public Guide for quick answers plus a personal checklist built from profile and shortlist, both reading the same content. Order: GM-22 profile model, GM-23 intake form, checklist from profile and shortlist (saved shortlist arrives with GM-42), the Guide page (restore from the stash), progress ticks (GM-43), timeline (GM-44), Arabic switch.
0. GM-18 is coded (see above): review the YAML, commit, push, PR, merge after GM-17 (which merges after GM-16). **GM-18b Arabic content is coded (see above); GM-19 is coded** (decided 2026-10-27: the checklist engine and UI read this content, so adding Arabic later means reworking them). Rule is in the bilingual memory note: our own text translated (owner reviews as native reader, Claude drafts only); Egyptian offices always in Arabic; German and official terms, URLs, program names and source quotes never translated; Arabic in `details.ar` plus a real `where_ar` field; missing Arabic falls back to English. GM-20 (checklist API) is coded. GM-21 (checklist UI) is coded. GM-22 (profile model) is coded. Next: GM-23 (intake form); no Egyptian university list (decided not to classify universities).
1. Check GM-13b and GM-14 in the browser, push, open the PRs, merge 13b first, then 14.
2. GM-15 first tests and a CI test job (first test: `egyptianDeadlines`).
2b. VPD indicator per program (small schema ticket, number to be assigned; do it with or just before item 3): today a program has no VPD field. Only `Deadline.applicationRoute` (uni_assist / direct / unknown) exists, and "uses uni-assist" is not the same as "needs a VPD" (uni-assist forwards the application, or the university asks you to upload a VPD yourself). Add `vpd_required` as yes / no / unknown with a source quote and verified date, like GRE; `program-facts.ts` then picks the standard path or the VPD path instead of showing both as "check per program". Until it exists the checklist shows both steps for uni-assist programs. Source: the university's admissions page or uni-assist's own university list; DAAD pages usually do not say.
3. "Sources checked" field per program (schema ticket, number to be assigned): which sources were searched and when, so `unknown` means "searched everywhere, not published", not "nobody looked".
4. Data pilot: about 10 programs from 4 to 5 universities (include uni-assist and direct), fully researched from DAAD, program page, admissions page, regulations PDF and uni-assist. Pages saved to `_inbox/`, Claude drafts records with quotes, owner verifies. Time every program.
5. Decide the real scope from the pilot hours, and run GM-28 (terms, scraping) before any automation. Then assisted extraction.

Workflow from GM-12 on: every ticket starts in plan mode, Claude implements and explains, the user reviews, then a new chat for the next ticket.

## Open decisions and notes
- Guide page alternative (parked 2026-10-28): one `/guide` page with all steps and documents for everyone, "If ..." lines on conditional steps, documents grouped by phase, shortlist removed, and a "How to apply" line on the program page. Revisit if the shortlist checklist feels too complicated. Known data issue: the high-school certificate step sits in the phase "Documents from your university" (rename proposal: "Your Egyptian papers", Arabic needs the owner's review).
- Data completeness (decided 2026-10-25): "unknown" is only allowed after searching every place a fact can live (DAAD page, program page, admissions page, regulations PDF, uni-assist). Facts that belong to the university or to Egypt (portal, semester fee, attestation steps) are entered once, not per program. Prefer fewer complete programs over many half-filled ones. Verify Egypt-side requirements against official sources.
- Scope: all CS and engineering programs (not 30), shown as unverified until reviewed. Target 2 to 3 months, realistic 3 to 4. Track real hours per ticket.
- GM-28 (can we pull DAAD data, what do the terms allow) stays in Sprint 4 but decides whether "all programs" is feasible. Flag it again before Sprint 4.
- Still to confirm by hand: HHU Duesseldorf semester fee (page says both 300 and 350 EUR, 350 is stored).
- Line endings (resolved for `api/`): git's `autocrlf=true` writes CRLF to disk, Prettier wanted LF, so lint showed `Delete ␍` on every line. Fixed with `"endOfLine": "auto"` in `api/.prettierrc`. `web/` has no Prettier yet, so decide the same there when it gets one.
- `page=abc` gives two messages (not less than 1, and not an integer): fine, but could be tidier.
- DAAD program pages seen so far have no GPA minimum, GRE, or document list; those come from university sites.
- Schema choices to revisit: `gre_status` reuses `YesNoUnknown` (ERD never listed its values); no unique constraint on Deadline rows; list columns (`subjects`, etc.) use an empty list for "no info".
- Postgres is also installed natively on Windows (port 5432). Our container uses 15433 (was 5433; Windows reserved 5433 to 5532 on 2026-10-30 and Docker could not bind it). If it breaks again: `netsh interface ipv4 show excludedportrange protocol=tcp`.
- Board and vision PDFs are now in `docs/` (`sprint-board.pdf`, `vision.pdf`).
- Board vs ERD gaps to settle before the tickets that need them: Step has no cost column (GM-10 and the checklist UI want cost); UserProfile has no university or graduation status (GM-22); no field records who verified a row (GM-36).
