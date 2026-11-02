## GM-04: API scaffold, config, validation

- 2026-10-21: Monorepo with api, web, worker folders. Reason: solo project, pieces change together.
- Folders are `api/`, `web/`, `worker/` instead of `apps/*`: only three parts, so an extra `apps/` level adds nothing but longer paths. Each folder keeps its own purpose.
- Env vars are validated at startup (fail fast): a bad or missing setting stops the app immediately and names the variable, instead of causing a mystery bug later.
- `!` on the env class fields: TypeScript can't see that `plainToInstance` fills them, and we never create the class with `new`. The `!` says "this gets assigned elsewhere". Only safe because of that.
- Ignored dev-only audit warnings: `npm audit --omit=dev` showed 0, so the warnings are only in dev tooling (Jest, SWC). `--force` does breaking major upgrades (e.g. a new Jest major) that could break the working scaffold for no real gain.
- `getOrThrow` instead of `get` for PORT: `get` returns `undefined` when missing, which forces a fallback (a guess). `getOrThrow` either works or crashes, so no guessing.
- ValidationPipe `whitelist: true`: removes the extra fields in a request.
- `forbidNonWhitelisted: true`: the request is rejected with a 400 error instead.
- `transform: true`: the raw JSON becomes a real instance of the DTO class, with types converted (e.g. `"5"` becomes `5` in query params).
- All three set to true: bad or unexpected input is rejected loudly and clearly, and only validated, correctly typed data reaches the code.

- API address lives in VITE_API_URL so it changes in one place when the API moves. Response types are promises to TypeScript, not runtime checks.
- CORS allows one specific origin (WEB_ORIGIN), not *, so only our own web app can read API responses.

## GM-03: local database

- DB container is exposed on port 15433 now (5433 first), not 5432: Postgres is already installed on Windows and uses 5432, so two databases on one port would clash or connect me to the wrong one.
- Image tag is pinned (`0.8.7-pg17-trixie`), not `latest`: `latest` can silently jump to a new Postgres or pgvector version and break my data or migrations. Pinning means the DB only changes when I decide.


## GM-08: Prisma

- Prisma pinned to exact 7.10.1 (no `^`): npm `latest` for the CLI was a release candidate (8.0.0-rc), and a stable CLI and client must match. I upgrade on purpose, not by accident.
- DB columns are snake_case via `@map`, TypeScript fields are camelCase: matches the ERD and normal SQL style while keeping the code idiomatic.
- `source_id` is NOT NULL on Program: the database itself enforces "every fact has a source", so it cannot be forgotten in code.
- Unknown optional program details are NULL, not defaults: guessing a value would break the trust rule.
- Indexes on Program foreign keys: Postgres does not create them automatically, and we will filter programs by university a lot.
- Whole ERD modelled in a second migration (`add_rest_of_erd`), not by editing the first: an applied migration is history and is never edited.
- Many-to-many links use explicit join tables (ProgramDocument, DocumentStep, StepDependency): I control table and column names, and can add columns to a link later.
- One `YesNoUnknown` enum for every yes/no/unknown field: the ERD uses the same three values everywhere, so one type keeps them consistent.
- `Report.targetId` has no foreign key: it points at different tables depending on `targetType`, and a database foreign key cannot do that.
- `Program.edition` = which yearly DAAD release (e.g. 2026/2027) the row came from; `daad_ref` is unique, one row per program. A newer release updates the row, and history lives in Source (fetched_at, content_hash). Keeping every edition as its own row would force every query and shortlist to pick "the latest", too much for v1. Reversible later with a new migration.
- `University.type` enum (university, applied_sciences, unknown): Germany has two main kinds of institution and students care which one they apply to. `unknown` is a real value, so we never guess the type.
- Step cost is real columns (min, max, currency), not JSON: the checklist has to sum and compare costs, and steps are priced in EGP or EUR.
- UserProfile gets university and graduation status/date: the intake form in the vision needs them.
- "Verified by" is deferred to GM-36: there are no user accounts until Sprint 6, and a text column now would have to be migrated into a foreign key later.
- Seed data lives in `api/prisma/seed/programs.ts`, the logic in `api/prisma/seed.ts`: adding a program means editing data only, and `npm run seed` wipes and rebuilds everything, so the DB is always reproducible from files.
- A missing requirement row means `unknown`: the matching engine and the UI treat an absent type as unknown, so we do not store empty rows for things a page never states.
- One `Source` row per citation (same URL, different exact quote): each fact points at the sentence that backs it. Raw page storage comes with the ingestion worker (GM-30), then we revisit.
- Use the same words for terms everywhere: `start_terms` uses `winter`/`summer` like `Deadline.intake`, and `study_modes` uses `full_time`/`part_time`.
- Summer deadline windows can cross new year (opens Nov, closes Feb): the timeline engine must treat opens-after-closes as starting in the previous year (GM-44).
- Entered 4 real DAAD pages before pushing and fixed what they exposed: fees have an applicant group (OTH charges only non-EU, which includes Egyptians), fees can be approximate, deadline dates are optional (Bonn and Düsseldorf only link to a page), area of study added, research institutes added as a university type. Real data finds schema gaps that thinking on paper does not.
- `Program.edition` is the DAAD release label shown on every page ("International Programmes 2026/2027"); the DAAD imprint says the database is published annually.
- After any schema change run `npx prisma generate`: Prisma 7 does not regenerate the client after `migrate dev`, so TypeScript keeps the old types.
- A deadline row with no dates still carries the apply link and the route (`unknown`), so the student always gets somewhere to go instead of an empty screen.
- Grade requirements are always stored as German grades (`worstAllowedGermanGrade`): one scale for matching, and the student grade is converted once at intake (GM-24). German-to-Egyptian conversion is not needed for matching, so it waits until we want to show it.
- Entered a 5th program (Deggendorf, a joint degree whose winter intake is handled by a partner university in the Czech Republic) with no study mode stated: the study_modes list stays empty (unknown), and the winter deadline row has no dates, only the partner application link.
- Semester fee that the DAAD page states two ways (Duesseldorf: 300 and 350 EUR): store the higher one, so a student never budgets too little; the conflict stays recorded in the program extra for a human check.
- Institution types come from DAAD Type of institution filter, entered by hand for now; for a bulk import, save one filtered result page per type and map institution names to types.

## GM-12: Programs API

- `PrismaService` is one shared client created by Nest (global module): one connection pool for the whole app, and any service can ask for it without wiring.
- `DATABASE_URL` is validated at startup like the other settings: the app refuses to start and names the variable instead of failing on the first request.
- CI runs `npx prisma generate` before lint and build: the Prisma client is generated code and gitignored, so a fresh checkout does not have it. Checked that generate needs no `DATABASE_URL`.
- Validation and CORS setup moved to `app.setup.ts`, used by `main.ts` and by the e2e tests: a test must run against the same rules as the real app, otherwise it can pass while production behaves differently.
- `field` filters the DAAD area of study (case-insensitive), `language` is limited to the languages we have data for, `intake` reuses the Prisma `Intake` enum: every bad value gets a 400 that says what is allowed, so a typo never looks like "no results".
- Pagination is page and limit (max 100) with a stable order (name, then id): pages never repeat or skip a program, and `total` and the page come from one transaction.
- API selects exact columns, never whole rows: internal fields like `Source.contentHash` stay private.
- API returns all fee, requirement and deadline rows: choosing the Egyptian row (non_eu, else all) is deterministic logic for the detail page and matching engine, the API stays faithful to the data.
- Jest needed two changes: `@nestjs/config` 12 is ESM-only, so ts-jest also compiles it (`tsconfig.jest.json` with `allowJs` and `esModuleInterop`), and test files use `import request from 'supertest'`. Only Jest uses that config, the app build is unchanged.
- Unit tests fake PrismaService (fast, no database), e2e tests use the real seeded database and run locally; CI test job comes with GM-15.

## Line endings

- Prettier `endOfLine` is `auto` in `api/`: on Windows git writes CRLF to disk (`autocrlf=true`) while it stores LF, and Prettier's default (LF) flagged every line of every file as an error. `auto` accepts whichever the file already uses, so lint and `--fix` stop rewriting files, and CI on Linux is unaffected. A `.gitattributes` forcing LF would also work but touches every file in the repo.
- `api/tsconfig.json` lists `"types": ["node", "jest"]`: VS Code bundles TypeScript 6, which no longer loads every installed @types package by default, so the editor showed 37 fake errors on test files while the project's own TypeScript 5.9 was fine. Listing them works on both versions.

## GM-13 program list page

- Filters and page live in the URL (`/?language=English&page=2`), not in component state: refresh, back button and shared links keep working, and GM-14 needs routing anyway.
- `react-router` 8.5.0 (pinned) for routing. Plain `fetch` + `useEffect` + `AbortController`, no TanStack Query yet: learn loading, error and stale-response handling first, revisit if pages grow.
- Each response is stored with the request key it answers; "loading" means the stored key is not the current one. An aborted request is ignored, so a slow old answer can never replace a newer one.
- Field, language and intake dropdowns use fixed lists in the web code (same idea as `LANGUAGES` in the API). Only "Computer Science" exists in the data now. A "list all fields" endpoint can come later.
- Every card shows an Unverified badge unless the API says `verified` (trust rule).
- `programs.service.ts` comment fixed: the batch `$transaction` runs at Postgres's default read committed level, so total and page are not one snapshot. Fine, because data only changes on seed or import.
- Removed the unused Vite demo `App.css`. `web/` still has no Prettier.

## Filters v2 (GM-13b)

- Scope: only public, low-cost universities. A data-entry rule, not a field or filter. Gap to revisit: DAAD's institution type does not separate public from private, and our schema has no field for it.
- No fee filter and no city filter. "No fees" on DAAD means no tuition, but every student still pays a semester contribution (about 300 EUR), and in our scope fees barely differ. Fees are shown as information only.
- Language filter is three-way (English only, German only, German & English). "has English" wrongly included German & English programs, and English only matters most for Egyptian applicants (no German certificate).
- Several values of one filter mean OR (`?intake=winter&intake=summer`), different filters mean AND.
- Our own two-level topic tree replaces DAAD's three levels (subject group, area, subject). Level 1 `category` (Computer Science, Engineering), level 2 `specialties`. Both are real columns on `Program`, derived at seed time by `src/programs/taxonomy.ts` (plain code). DAAD's own fields stay stored untouched as the source facts.
- Engineering specialty = the DAAD area itself (24 areas), so we do not need DAAD's engineering subjects. CS specialties group DAAD's 14 CS subjects into 7 (AI, Data Science, Software Engineering, Computer Science core, Computer Engineering and Systems, Applied Informatics, Information Systems and Management). The grouping is my proposal and needs the owner's review.
- Cybersecurity is not a DAAD subject, so it comes from a name rule (name contains "security" or "cyber"). Programs matching nothing get specialty "Other", and the seed prints anything it could not place.
- The old `field` filter (DAAD area of study) is gone from the API, replaced by `category` and `specialty`.
- Filter counts (`GET /programs/filters`) are over all programs, not the current selection, so numbers do not jump while filtering.
- Admission test = a test taken before acceptance, stored as Requirement type `admission_test` (status yes/no/unknown) with `value` `{ kind, mode, date, dateNote }`. The date is optional because pages often do not publish it; never guessed. The card shows a tag only for status yes. Not a filter.
- UI wording and controls: "Type of institution" (not "Institution"), and "Beginning" as a dropdown (All, Winter, Summer) like the others. Picking both semesters meant "any", the same as All, so a dropdown loses nothing. The API still accepts repeated `intake`. Sort was removed from API and web: not useful, the list is always ordered by program name.

## GM-14 program detail page

- The detail page picks the Egyptian deadline row in the web (`web/src/lib/egyptianDeadlines.ts`): per intake `non_eu`, else `all`, else "not known yet"; `eu` rows are never shown. The API still returns every row. It is plain code so GM-15 can test it.
- Admission test has its own section with three states (test / no test / not known yet). A missing row counts as "not known", never "no". A missing date shows "not published", never a guess.
- One `SourceNote` (quote, URL, date checked) under every fact, collapsed by default so the page stays readable.
- Shared display words live in `web/src/labels.ts`, so the card and the detail page say the same thing.
- "All programs" link goes to `/` without the old filters. Keeping them needs the previous URL; revisit if it annoys.

## GM-15 first tests and CI

- The programs service tests already existed from GM-12 (they fake PrismaService), so GM-15 added no new API tests. The gap was CI: it only linted and built. Now both CI jobs also run `npm test`.
- Web uses Vitest, not Jest: it reuses the Vite setup, so none of the config workarounds the API needed. Environment is `node` (no DOM) because the first tests are plain functions. Add jsdom and Testing Library only when a component needs testing.
- Tests import `describe`, `it`, `expect` from `vitest` explicitly, so no global types or tsconfig change.
- e2e tests stay out of CI: they need the seeded Docker database. A CI job with a Postgres service is a later call.
- Checked the `egyptianDeadlines` tests really guard the rule: swapping `non_eu` for `all` in the code made 2 of them fail.

## GM-16 Egypt process research (batch 1)

- Scope: attestation chain only (university stamps, Foreign Ministry, translation, TLScontact, embassy legalization), plus a draft section on anabin and ZAB. The rest of the board's list (uni-assist, language tests, blocked account, insurance, visa) is batch 2. Reason: stop after the part the owner knows first-hand, then decide from the real hours spent.
- Two chains, not one: university papers are issued in English (no translation); the high-school certificate is Arabic and goes Foreign Ministry, then German translation, then embassy.
- Private universities get a separate step (S2b, Supreme Council of Universities stamp) instead of the registrar stamp. Source is the owner only, so it is marked first-hand.
- Owner's own experience is recorded as "first-hand" with a date and needs an official page before it counts as verified. Reason: the project rule says every fact has a source.
- Official fee numbers are stored with the date checked, because the embassy fee is collected in EGP and changes with the exchange rate.
- The anabin and ZAB section is labelled draft: the official guide is written for visas and work, not admission, and we could not confirm whether Egypt is a country where H+/- applies or what H- means. Not to be seeded yet.
- Verification pass: every quote re-checked against its page. Search-engine summaries are not a source: they gave a wrong ZAB fee (200 instead of 208) and a courier price that is not on the page.
- Not decided yet: an `anabin_status` field on `University`, and a "asks for ZAB statement" field per program (ERD decision for a later ticket).

## GM-16 Egypt process research (batch 2)

- Scope ends at the visa appointment and the flight. Post-admission steps (registration, residence permit, enrolment, housing) are out for now; GM-46 can add them later. Reason: the owner has no experience there, and the guide should only cover what students need before leaving.
- Lean rule: the guide holds only what students need. Small details (cash vs card at the centre, which ministry office, exact fee start dates) stay `unknown` or are dropped, not chased.
- The visa is where legalization is required (embassy sheet). Programs need the papers to apply, but not legalized. So the chain from batch 1 is a visa step, and "legalized" is not a per-program field.
- uni-assist has two paths, standard and VPD, and both cost the same (EUR 75 first course, EUR 30 each further). Which one a program uses is per university, so it belongs on the program or university record, not in the Egypt data.
- Language requirement varies per program in three patterns (an English test, a medium-of-instruction letter instead, or an English test plus a German level), so the requirement field must allow "one of these" and "both".
- Language tests are links only, no fees or descriptions copied. Reason: fees change, and the official pages are the source.
- Blocked account: official figure is the embassy's 992 EUR per month, 11,904 per year. Fintiba is a provider, not an authority, so its "accepted by all embassies" is not stored as fact. Fintiba fees are stored with a note that the source article is dated 2017.
- Third-party files (embassy PDFs) go in `_inbox/`, not in git. The owner's anabin screenshot is an example only and is not committed.

## GM-17 content as code

- Steps and documents live in `api/content/steps.yaml` and `documents.yaml`, imported with `npm run import:content`. YAML, not JSON: long quotes and Arabic read well, and comments let us mark what is first-hand.
- `Step.key` and `Document.key` (unique): the random uuid cannot tell the importer whether a file entry is new or edited. A key lets an edit update the same row, so future user progress that points at a step survives re-imports.
- The importer is a sync, not a wipe: match by key, update in place, delete rows whose key left the files, all in one transaction. Programs are never touched. `seed.ts` still wipes everything and then calls the same importer.
- Validation (zod, plus cross-checks) runs before the database is touched: duplicate keys, unknown step keys, dependency cycles, missing source, bad cost. A wrong file stops with the item's name.
- Source per item with `checked_at` (the day it was read). First-hand items use `url: first-hand` and a quote saying whose experience and when; no schema change for a nullable url. `verified_at` (Step.lastVerifiedAt) is set only when an official page confirms the step, so first-hand steps stay unverified.
- `depends_on` means all, `depends_on_any` means at least one (the Foreign Ministry step needs the registrar stamp OR the Supreme Council stamp OR the high-school certificate). The any-list is stored in the display JSON because the join table can only say "all"; the checklist engine (GM-19) reads it.
- `estimated_days` is the upper end of the known range (14 for "1 to 2 weeks"), so the timeline does not promise too little time. Unknown stays out of the file, never a guess. A cost holds one currency, so the visa is EGP 5,880 (4,410 + 1,470).
- Moved from GM-16: 13 steps and 11 documents. Left out on purpose: anabin and ZAB (draft), language-test links, per-program facts.

## GM-18 Egypt content
- GM-18 closes gaps instead of reaching the board's "30 to 50": 15 steps and 18 documents now. Padding would break "never guess" and "lean content only". The count ends where the researched content ends.
- Visa documents are real documents now (passport, VIDEX form, photos, admission letter, proof of funds, insurance proof, language proof), all from the Cairo embassy sheet. The sheet names legalization only for diplomas, so their attestation and translation stay `unknown`, not `no`.
- "Common mistakes" are `warnings` and only repeat facts from the research (English papers must be originally English, VPD must be uploaded by the student, travel insurance can exclude long stays). No new claims.
- The board's "every item has a last-verified date" is not met on purpose: first-hand items have a source and `checked_at` but no `verified_at`, because that needs an official page. No step was upgraded in this ticket; none had an official page that confirms its core claim.
- Still out: anabin and ZAB, direct-application mechanics (no source), post-admission (GM-46).
- Arabic content becomes its own ticket GM-18b, done before GM-19. The users are Egyptian students, so Arabic is core, and the checklist engine and UI read this content, so it is cheaper to add it now than to rework them later. The board's GM-55 (Sprint 8) is replaced by it.

## GM-18b Arabic content
- Arabic sits inline in the same YAML item, in an `ar:` block next to the English. One file per type, so EN and AR are read side by side and the validator can check them together.
- Every Arabic part is optional (missing = English shows). Not translated, on purpose: source quotes, URLs, German and official terms (Sperrkonto, VPD, uni-assist, TLScontact, Zulassungsbescheid). Egyptian places are Arabic in both languages.
- Arabic goes in `details.ar` (display only, like the other details). `Step.where_ar` is a real column because the place is the one thing a student must find on a map or say to a taxi driver, so it should not hide inside JSON.
- `Document` got a `details` JSONB column so documents work like steps, instead of a `name_ar` and `notes_ar` column pair per language.
- The importer rejects Arabic `tips` or `warnings` whose count differs from the English list. A shifted list would show the wrong advice under the wrong tip, and nobody would notice.
- The migration `20261026231401_arabic_content` has an earlier timestamp than GM-17's hand-written `20261027120000_step_document_key`. It still works on a fresh database because the two touch different columns; just don't be surprised by the order.
- Claude drafted all the Arabic. It counts as a draft until the owner has read it as a native reader.

## GM-19 Checklist engine
- A step's rule is a machine-readable `when` in the YAML (all keys must match); the free-text `applies_to` stays only for display. Reason: content owns the rules, so a new conditional step needs no engine change. Unknown keys in `when` are rejected so a typo cannot switch a rule off.
- A missing profile fact is never guessed: the step is kept and marked `conditional` (`unknownFacts` says why). Only profile facts make a step conditional; a program that does not match is simply not counted.
- Program facts come from data we have: route from the Egyptian deadline row, language test from the level requirements. VPD and certified copies show for uni-assist and unknown routes as "check this program", since no data says more. The direct route has no sourced steps, so the engine returns a note instead of inventing any.
- The engine takes the content file types as input, not database rows, and does no I/O. GM-20 maps the database to this input.
- Order: topological sort; ties go to lower phase_order, then file order. Edges to dropped steps are ignored; depends_on_any waits for every kept member.
- Documents show when a kept step processes them, when they have no steps (CV and the like), or when a program names them; each once, with `neededBy` (empty = everyone).

## GM-20 Checklist API
- `POST /checklist` reads steps and documents from the YAML files (loaded once at startup), not from the database. The files are already exactly the type the engine takes, and a broken file stops the boot instead of failing a request. Cost: editing YAML needs an API restart.
- The shortlist is sent as program ids in the body until profiles exist (GM-22). Unknown id gives 404 with the ids, never a quietly shorter list. An empty shortlist is fine and returns the general steps.
- Route from the Egyptian deadline rows: `uni_assist` if any intake uses it, `direct` only if every row says direct, otherwise `unknown`. No language requirement rows counts as "test needed", because not having looked is not the same as "no".
- Answer is `200`, not `201`: nothing is created. The response adds the derived `programs` so the UI can show why a step appears.

## GM-21 Checklist UI
- One checklist path, not separate public and private pages. Only one step differs (registrar stamp for public, Supreme Council stamp for private); the other 14 are identical. We do not classify Egyptian universities and the student does not pick a type: everyone sees both stamp steps marked "Depends on your university" and checks which one their own university offers (final, 2026-10-28). Reason: the official categories are wider than public/private (SCU counts: 28 government, 33 ahlia, 39 private, plus technological, foreign branches, special), no official page lists names, and the research cost more than it was worth.
- The shortlist is kept in localStorage (`ga.shortlist`) until GM-42 moves it to the database. localStorage is treated as untrusted text: bad JSON, non-strings and duplicates are dropped, and the list is capped at 20 (the API limit).
- One small store (`lib/shortlist.ts`) shared by all buttons, so the card, the detail page and the "Checklist (n)" link stay in sync without a state library.
- The web types mirror the content files' snake_case keys on purpose (no renaming layer): less code to keep in step with the API.
- A step shows "confirmed by an official page" only when it has `verified_at`; first-hand steps say so. "First-hand" is printed as text, never as a link.
- Cost is shown per step, never summed, because many costs are unknown and a total would look more certain than it is. Days read "up to N days" because the stored number is the upper end.
- A stale id in the saved shortlist gives 404 from the API; the page then offers "Clear my list" instead of a dead-end error.
- English only for now. Arabic place names (`where_ar`) already show next to the English place; the full language switch and RTL layout are a separate ticket.

## Target shape: Guide plus personal checklist (decided 2026-10-29)
- Two views on one body of content. The **Guide** is a public reference page, the same for everyone, for quick answers: plain headlines, every step and document, an "If ..." line on steps that only apply to some students, searchable or with a jump-to list. The **checklist** is the plan: built from the student's profile and shortlist, only what applies to them, with progress ticks and later "start by" dates. Each checklist step links to its Guide entry.
- One source of content (the YAML files) and one shared step card for both, so a fix shows in both views. The engine and `POST /checklist` power the checklist; the finished Guide (with summaries and phase intros) is saved in `git stash` ("GM-21 guide page (undo)") and comes back as its own ticket.
- Build order: profile and intake (GM-22/23), checklist from profile and shortlist, the Guide page, progress ticks (GM-43), timeline (GM-44), Arabic switch.

## GM-22 Profile model and intake DTO
- A profile is validated, not stored: `POST /profile/validate` returns it cleaned (200) or a 400 with messages. Reason: no accounts until Sprint 6, and the form (GM-23) keeps the profile in the browser. The `user_profile` table stays for later.
- Every field is optional; a given field must be valid. A missing fact is unknown, never a guess, same as the checklist.
- Rules that need data (grading ranges, test score scales, date vs status) live in `profile.rules.ts` as plain functions; the DTO only calls them. GM-25 matching can reuse the same numbers.
- Grading systems: `percentage`, `gpa_4` and `german` (1.0 best to 5.0, 4.0 is the worst pass; some Egyptian universities already grade this way, added 2026-10-29 at the owner's request). Programs state their limits as German grades, so percentage and 4.0 inputs are converted in GM-24 and a `german` input is used as is. Others (for example a 5-point scale) wait until the owner confirms they exist in Egypt. GPA is stored as entered; the German grade comes in GM-24.
- Certificates are `{ test, score?, cefr? }` per language. Score is checked on the test's own scale (IELTS 0 to 9 in halves, TOEFL iBT 0 to 120, TestDaF 3 to 5, DSH 1 to 3); Goethe and telc take a CEFR level only. Scales are unverified against official sites.
- `graduated` needs a date that is not in the future, `final_year` one that is not in the past: catches a mixed-up form early.
- `ChecklistProfileBody` (universityKind) is untouched; connecting the profile to the checklist is a later ticket.

## GM-23 Intake form
- The form saves only on the last step, and only after the API accepts the profile. No half-finished draft is kept: a refresh mid-form loses the unsaved answers, but the saved profile is never invalid. Reason: one store instead of two, and the board only asks that the profile survives a refresh.
- Web copies the test names and levels from the API rules but not the score ranges. The API is the only judge of a score, and its message is shown to the student.
- Form fields are strings (`ProfileForm`) and are converted to the API shape (`Profile`) in one place, `formToProfile`. localStorage is read through the same conversion, so a hand-edited value of the wrong type becomes unanswered.
- Changed GM-22 (2026-10-29, owner): degree, field, university, graduation status, grading system and grade are now required by `POST /profile/validate` and marked * in the form. Language tests, GRE, graduation date, target intake and preferences stay optional. Reason: matching cannot say anything without the six, while a missing test or GRE is a normal "not yet" and becomes unknown.
- Degree and field of study are fixed lists (2026-10-29, owner approved). Degree: BSc, BEng, other bachelor. Field: the CS specialties and the 24 engineering areas from `taxonomy.ts`, plus "Other", so matching (GM-25) compares like with like. The lists live in `profile.rules.ts`; `GET /profile/options` serves them and the form fetches them instead of copying. University stays free text until we have a checked list of Egyptian universities. Both lists need the owner's review.

## anabin steps
- Egypt check is taught, not computed (2026-10-29): we do not hold anabin's per-degree lists, so three steps tell the student how to read anabin and what the result means (listed and "Corresponds" = no ZAB statement; not listed = ZAB statement; H- = ask the university). Reason: a wrong "you are fine" is worse than "please check", and the degree lists are short, change, and are someone else's database.
- The ZAB step has no machine condition yet (`when` only knows university kind), so it shows to everyone with "only if" wording. A real condition needs the anabin status as a fact (universities ticket).
- Even H+ universities get the degree check (the official guide says so); the sources are written for visas and work, so none of the three steps has `verified_at`.
- Updated 2026-10-29 (owner): H- wording now comes from anabin's own comment (not recognised by the Egyptian Supreme Council, cannot be evaluated). The owner states German universities do require the ZAB statement, first-hand, so step a3 says so; it still has no `verified_at` until an official page is found.
- Profile form checks each screen (2026-10-29): Next asks `POST /profile/validate` and only shows messages about fields on that screen. The API now returns `fields` (messages by field) next to `message`, so the web never copies score or grade ranges. Reason: GPA 7 on the 4.0 scale used to pass until the last screen.

## GM-23b Egyptian universities list
- The list is `api/content/universities.yaml`: 92 universities from anabin's Egypt list (export of 2026-10-30), loaded at startup like the steps. No table, because it is read-only data that changes about once a year. The 181 institutes are not in it. Reason: anabin decides recognition in Germany, and a short list stays easy to keep fresh.
- The profile stores the university **key**, never the name. A name can change (Helwan is now Capital University, kept as `former_names`); a key does not. `POST /profile/validate` accepts only a listed key or `other`; free text from before is dropped and the student picks again.
- anabin status (`h_plus`, `h_plus_minus`, `h_minus`) stays in the backend. `GET /profile/options` sends key and names only; the web sends the key to `POST /checklist` and the service looks the status up. Reason: the status is anabin's data, and the student only needs the consequence.
- `other` means "status unknown", not "not in anabin". The student then sees the normal anabin check steps and no ZAB claim.
- ZAB step a3 uses `when.required_if_anabin_status: [h_minus]`: required for H-, otherwise conditional, never dropped. For H+ and H +/- it stays conditional on "your degree in anabin" (step a2 decides), for `other` on "your university in anabin". Reason: a listed university can still have an unlisted degree.
- What the ratings mean is taught in step a1, from anabin's own research guide (rechercheanleitung-hochschule, saved 2026-10-30: H+ state-run or state-recognised, H +/- additional criteria must be met, click the status for more) plus a University of Stuttgart GRADUS guide (2019, doctoral applicants) for the "depends on the degree program" part. The student is told to click the status in anabin for its own explanation. The checklist treats H +/- like H+ (a3 stays conditional on the degree). Stamp steps still ignore the list: we do not classify universities as public or private (GM-21 decision stands).
- Arabic names come from anabin where it has one; Ain Shams from the ministry page. Capital University carries the Arabic "جامعة حلوان" (what anabin and the ministry show) until the owner confirms the new name.

## GM-24 Grade converter
- The conversion is the modified Bavarian formula, `1 + 3 * (Nmax - Nd) / (Nmax - Nmin)`, as plain code in `grade-conversion.ts`. The formula comes from university pages that cite the KMK rule (Osnabrück, Passau, DHBW), not from the KMK text itself: owner to verify.
- Pass mark (Nmin) is the one weak fact: no Egypt-wide official figure was found and faculties differ (GPA 1.0 or 2.0), and the formula changes with it. So there is no default: the student must give the pass mark from their transcript for GPA out of 4.0 (owner, 2026-10-30). The German scale rejects a pass mark (4.0 is fixed) and shows no conversion note. Without a pass mark the API answers 400 (profile and `german-grade`).
- Truncate to one decimal, do not round (owner chose it; the KMK wording is "es wird nicht gerundet"). Sources disagree (Landshut and Leuphana round to German grade steps), so the disclaimer says each university decides.
- A grade below the pass mark gets no German grade and a reason, not a 400 error: it is a real answer, not a typo. A `german` grade passes through; above 4.0 is a fail.
- Derived, not stored: `POST /profile/german-grade` computes it on request from system, grade and optional pass mark. The profile keeps what the student typed (plus `minPassGrade`). Separate from `validate` because the Grades screen only has those three answers. GM-25 matching calls `convertToGermanGrade` directly.
- Changing the grading system clears the pass mark in the form (60 means nothing on a 4.0 scale).
- `GRADE_SCALES` holds only the best grade (Nmax) per system; no pass-mark defaults are stored.
- Percentage grading system removed (owner, 2026-10-30): grading systems are now `gpa_4` and `german` only. Reason: with no safe pass mark to assume, a percentage input would always rest on the student's own number anyway, and the owner did not want it offered. Saved profiles with `percentage` are refused by `POST /profile/validate` and the student picks again. Reverses the percentage part of the GM-22 grading-systems decision above.

## GM-25 Matching engine
- Status is strict: any `not_met` means not eligible, all `met` means eligible, anything else is partially eligible. Reason: "unknown stays unknown". A looser rule would call a program with no data "eligible". Cost: today no seeded program can be eligible for anyone (no GRE rows, degree-field rows are free text).
- One reason per requirement row, each with its own source, a `code` and `values` next to the English message. Reason: tests do not break when wording changes, and the Arabic switch can translate from the code without touching the engine (same idea as GM-18b).
- A failed degree (below the pass mark, or a German grade above 4.0) is `not_met` on every program, even with no grade row. Only a missing grade or pass mark is unknown. Reason: a failed degree is a fact about the student, not a gap in the program's data. `convertToGermanGrade` got `failed` so matching does not read a text reason.
- Language: score against score for the same test, else CEFR level against level, else unknown. No IELTS-to-CEFR table, because we have no verified source for one. A level that is high enough with a test the program does not list is unknown, not met.
- A failed language test on a row with `exemptions` is unknown, not `not_met`. Reason: we do not ask about medium of instruction, so we cannot tell whether the exemption applies; a false "not eligible" hides a real option, a "partial" with the numbers does not. A row with section minimums is unknown when the overall score passes, because we only hold the overall score.
- "TOEFL iBT (since 2026)" entries are never compared with the profile's 0 to 120 score. The scales differ and the profile cannot take the new one yet.
- MOI letter (owner, 2026-10-30): some programs accept a letter from the university saying the degree was taught in English instead of an English test, so a student without IELTS can still meet the row. Only a bachelor taught in English can get the letter; a student taught in Arabic needs the test anyway. The row says so with `moiAccepted: true` in its `value`; the student answers one optional question, `taughtInEnglish` ("Was your bachelor program taught in English?": yes / no / not sure). Reason for this wording over "can you get a letter?": it is easier to answer and it is the real condition. Both the program's data and the student's answer must exist, because guessing either side would break the trust rule. A passing test is still the reason shown; `yes` is met with or without a test; no answer keeps the row unknown (a failed test stays unknown, not a fail); `no` means the test rules apply. English only. No seeded row has `moiAccepted` because none states it. Mock programs for the tests live in `matching.scenarios.spec.ts`, not in the seed: the seed writes to the database, and an invented program there would show to students with a fake source.
- GRE: a student without one gets unknown, not a fail. Same as a language test not taken yet: fixable.
- Degree field: free-text rows stay "check manually". A row can list `acceptedFields` (names from the profile's field list) to be checked exactly. No seed row uses it yet; without it no row could ever be met and eligible could never happen.
- `fieldFit` is separate from the status and never changes it. A graduate of a neighbouring field may be accepted by name (HHU takes Electrical Engineering for an AI program), so only the program's rule decides. It is the one signal that separates a Civil Engineering student from a CS student today, so GM-26 can sort by it.
- Not judged: admission tests and "other" rows (they stay on the program page), target intake and language preference (filters), anabin status (the board does not list it).

## GM-26 Matching API and results UI
- `POST /matching` takes the whole profile in the body and reuses `ProfileBody`: the profile lives in the browser until accounts exist, and the same rules as `/profile/validate` mean the engine never sees a half-filled profile. Answers 200, nothing is created.
- The API groups and sorts, the web only shows. Reason: the status and the order are rules, and rules stay in plain tested code in one place.
- Inside a group, programs sort by `fieldFit` (same specialty, same category, unknown, different), then name. Reason: it is the one signal that tells a Civil Engineering student from a CS student today, and it never moves a program between groups (GM-25).
- The profile's target intake and language of instruction hide programs, and the answer says how many (`hiddenByPreferences`). Reason: all 5 seeded programs are English-only, so a "German only" student would see a blank page with no explanation. A program whose terms or languages are unknown stays, because unknown is not a mismatch.
- The empty "Eligible" group is shown with an explanation, not dropped. Reason: today it is empty for everyone (no GRE rows, free-text degree rows), and a missing section would look like a bug.
- The result card is the list page's card plus the reasons (`ProgramCard` takes children), with the same `listSelect`. Reason: one card, so the admission test tag shows here too (matching does not judge admission tests).
- Reasons show Not met first, then Not known yet, then Met, each with an outcome word (not only a colour) and its source note. Reason: what the student must fix or check comes before what is fine.
- A saved profile the API refuses (a 400) shows the messages and a link to the profile, not a generic error. Reason: a graduation date can become invalid later, and the student can fix it.
- No paging: 5 programs now. Revisit with bulk import, since every reason carries a source quote.
- Card titles are `h3` on the matches page (`titleLevel` prop): the group names are the `h2`s, so a screen reader can tell which cards belong to which group.

## GM-26b Requirements fully checked
- A requirement the program's full list does not mention is "not required" (owner's point, 2026-10-30): requirement lists name what you need, and programs never write "we do not require X". My first rule ("the program must say no") did not match how pages are written.
- The one caveat kept: this holds only when the FULL list was read. Our programs come from DAAD summary pages, which skip things (often the grade limit, which sits in the regulations PDF). So "not listed" counts as "not required" only on a program marked fully checked; otherwise it stays unknown. Reason: telling a student "eligible" when a hidden limit exists is the worst mistake the app can make.
- The flag is a date plus the pages read (`requirementsCheckedAt`, `requirementsSources`), not a plain boolean. Reason: "complete" must say what was read and when (trust rule), and a date can be re-checked each season. Not every program has every source (a direct-route program has no uni-assist), so a person decides what "full" means; the seed only refuses a date with no sources.
- Only a missing row changes. A row entered as `unknown` stays unknown: that means someone looked and could not tell, which is a different fact from "not on the list".
- The checklist's `needsLanguageTest` follows the same rule, so "English: not required" on a match card never sits next to a "take a language test" step.
- Nothing is marked checked until the owner has read the pages for that program; the mechanism ships with all 5 seeded programs unflagged. A temporary flag on one program was used only to test the browser, with a fake source, and reverted.
- Known limit, left as is: free-text degree rows (`academic_background`) stay "check manually" even on a checked program, so Eligible needs an `acceptedFields` list or no degree row. Judging free text is not safe to automate (GM-25 decision stands).

## GM-26b OTH pilot data (2026-10-31)
- A requirement row can name its own source page (`sourceUrl`, default the DAAD page). Reason: OTH's own program page and the SPO PDF are better sources than the DAAD summary, and a quote must point at the page it was read on (trust rule).
- OTH German A2 is required but can be submitted by the end of the first year (own program page). Stored as `submitLater: true` plus the note. Owner decided it counts as Met with a visible note, since it is not an admission requirement. The Goethe-only "accepted" list was removed: DAAD gives it as an example ("e.g."), and a list would make the engine reject other official A2 certificates.
- OTH "Proof is not required if the university entrance qualification or university degree was obtained in English" (SPO §5(5), sentence 3) is stored as `moiAccepted: true`, with the quote and URL in `moiEvidence`. Reason: the condition (degree obtained in English) is exactly the student's "taught in English" answer. The regulations do not say how it is proved and the examination board can ask for more, so the message tells the student to check.
- The grade limit comes from OTH's program page ("equal to a grade of 2.5 or better in the German system"); the SPO says "good" or better. We store 2.5.
- Route is `uni_assist` (the program FAQ says credentials "must" be reviewed by uni-assist; the SPO says "advised"). The conflict and the deadline conflict (SPO 15 July / 15 January versus the program page, DAAD and the live portal) are kept in the program's `extra`. We store the dates three sources agree on.
- OTH is not marked fully checked: two regulations it refers to were not read (the aptitude framework statute and "§ 3 (6) sentence 2" of the enrolment statute), uni-assist's own page was not read, and two facts conflict. See progress.md.
- The research ran in Claude in Chrome (Opus, high). The quotes were re-checked against the live page and the PDF text before entering. A browser assistant can misquote, so this check stays part of the pilot.
- A row with `submitLater: true` is Met with code `can_submit_later` unless the student already has a passing test (then the real result shows). Never `not_met` and never `unknown`: a requirement that is only due after admission cannot block the application. The message always says it is still needed and when, so "Met" does not read as "you do not need it". Generic for English and German rows, no OTH special case.
- Binding source wins: OTH's English accepted-test list and the German deferral now cite the enrolment statute (7th amendment, 24.03.2026), not DAAD or the welcome guide. Where a lower source is more lenient (welcome guide TOEFL 71) we use the binding number (80); where it is stricter (VPD "must", portal deadlines) we keep the stricter one and note the conflict in `extra`. The statute's list is not exhaustive ("insbesondere"), but we store only what is named, so a student with another test sees "check the program page", never a false "met".
- The MOI wording no longer says "the program accepts an MOI letter". OTH's source says the English proof is not needed when the degree was obtained in English, and none of the documents mention a letter. The message now says that, and advises asking the university for a letter and checking how to show it.
- The German deferral note now says missing the date means de-registration (enrolment statute §8(7)(a)), because "Met" must not read as "no deadline".
- One question keeps OTH from being marked fully checked: whether the framework statute's essay (at least 1000 words) applies (see progress.md). Reason to wait for OTH's answer: an unresolved doubt about a required document is exactly what the blocker list is for.

## GM-26c Two checks
- "What the student HAS" and "what the student DOES" are checked separately (owner, 2026-10-31). Reason: only the first decides a match. An unanswered question about an essay says nothing about GRE, so it must not turn a GRE row back into "Not known yet". Admission tests and "other" rows were already outside matching (GM-25); this applies the same line to the "fully checked" flag.
- "Fully checked" is both checks, derived and never stored. Reason: a stored third flag could disagree with the two dates.
- The matching check keeps its existing columns. Reason: the engine, the migration and the data already mean exactly that; only the written definition changed.
- Open questions are plain sentences in `Program.extra.openQuestions`, read through one helper. Reason: they are display-only (JSONB per the project rule), and a helper makes bad JSON mean "no questions" instead of a crash.
- OTH is checked for matching and not for steps. Its degree row stays "check manually": the regulations say the examination board decides on the relevance of the degree, so listing exact fields would turn "check" into a possibly false "not eligible".
- A blocker defaults to affecting matching and is "steps only" only when it concerns a procedure or document. Reason: a wrong "steps only" tag could hide a requirement the student must satisfy, which is the worst mistake the app can make.

## GM-26d Field of study in two levels, and the OTH degree rule
- The profile asks the field of study in two levels, like programs (owner, 2026-11-01): `fieldCategory` first (required), then the specialty inside it (optional). Reason: AI is part of computer science, and a flat list that mixed it with Civil Engineering made it impossible to say just "Computer Science" and awkward to write a rule like "computer science degrees". Reverses the flat-list part of the GM-23 decision.
- The tree is the one we already derived from DAAD (subject group, area, subject, collapsed to category and specialty). The owner's fresh DAAD collection (2026-10-31) matched it exactly, so nothing was added. We stay at two levels: the 14 CS subjects stay grouped into 7 specialties and the engineering areas are the specialties. Reason: one set of words for programs and students; the raw DAAD fields stay stored on each program, so regrouping later means changing the derivation and reseeding, not the programs.
- A specialty is optional ("not sure" is a normal answer). A rule that lists exact specialties then asks the student for the specialty (unknown), never guesses. Reason: guessing a specialty from a category would break the trust rule.
- A program row can say `boardDecides: true` next to its `acceptedFields`: a specialty on the list is Met, one off the list is "not known yet" (never a no), because OTH's regulations say the examination board decides about comparable degrees. Without the flag, off the list is still a no. Reason: telling a mechanical engineer "not eligible" when the board might accept them would hide a real option.
- The credits a degree needs are a separate row (`kind: 'ects'`) with its own reason (`degree_credits`), always "check yourself". Reason: the profile does not ask for credits (Egyptian bachelors use credit hours), and without this row an AI student with everything else met would see OTH as Eligible, which overpromises. A program with no credits row gets no credits reason, so the other cards do not change.
- OTH's field list is my reading of the SPO sentence, mapped to our field names (owner reviews it): all CS specialties with a technical focus, Electrical Engineering and Mechatronics are named; Applied Informatics, Information Systems and Management and every other engineering area are left to the board.
- A profile saved before the change is refused and the student fixes it; the form fills the category in from the old specialty. No migration: profiles are not stored on the server.

## GM-27 Shortlist
- The board's Done-when ("the checklist uses the shortlist") was already met by GM-21, so GM-27 only hardened the store. Reason: building a second shortlist would have duplicated working code.
- `add`, `remove` and `clear` start from the store's current list, not from the list the component saw at its last render. Reason: a render-time copy can be out of date, and writing it back silently deletes what was added since.
- The store listens to the browser `storage` event (only while a component uses it) so a second tab updates at once. When nobody was listening (e.g. the profile page) it re-reads storage on the next subscribe, and keeps the same array if nothing changed (a new array would make the checklist page fetch again). Reason: two tabs would otherwise overwrite each other's changes. Cost: none beyond a few lines; the pure rules (`addToShortlist`, `removeFromShortlist`, `shortlistFromStorageEvent`) are tested without a browser.
- A stale id still clears the whole list ("Clear my list"), not only the missing ids. Reason: the API names the ids inside a message string, and parsing a message is fragile. A structured `missingIds` field is the right fix, later, if it ever matters (GM-42 moves the list to the database anyway).

## GM-28 DAAD access decision
- **Decision (owner, 2026-11-01): scrape DAAD directly. No API, no asking permission first, no manual-only route.** Reason: "all programs" is the product's promise, and typing each one by hand does not get there. The owner takes the legal risk knowingly.
- What was found (2026-11-01): DAAD offers no public API or data licence. Its imprint says all website content is copyrighted and says nothing about reuse or automated access. `www.daad.de/robots.txt` blocks nothing, `www2.daad.de` has no `robots.txt`, and neither has a data-mining opt-out file. The site's own `search.json` answers without a login. Universities pay GATE-Germany per listed program per year (EUR 100 to 800), so the database has a real owner.
- **Known risk, written down so it is not forgotten:** German database law (UrhG § 87b) protects the maker's right to copy and publish a substantial part of a database, and repeated systematic taking can count too. Our pull is up to 751 of 1,765 Master's entries. "The site does not block it" is not the same as "we may republish it". The risk is highest if we show DAAD's text to students at scale, so what students see stays our own wording plus short quotes with a link back, and raw pages stay in `_inbox/`. If DAAD objects, we stop and delete.
- The `CLAUDE.md` rule "check DAAD and university terms before building any scraper" was removed on the owner's instruction. Reason: the check was done (above) and the decision is made.
- The pull is a one-off script (`api/scripts/pull-daad.ts`, `npm run pull:daad`), not the worker. Reason: GM-29 and GM-30 build the real fetcher for university pages; this gets the DAAD layer now. It saves raw list JSON and every detail page to `_inbox/daad/` (gitignored), skips pages already saved, waits 2 seconds between requests and stops on 403 or 429. The pause is for practical reasons: a block halfway through would cost the rest of the pull.
- Scope is CS and Engineering only: Engineering Sciences (`subjectGroup[]=56`, 467) plus the Computer Science area (`subjectGroup[]=193`, `fos[]=226`, 284), Master's only. The two overlap, so the ids are merged (693 different programs). The script refuses to run if DAAD's own counts differ from these, so a changed filter cannot silently pull the wrong set.
- The pull does NOT filter by fee, language or public versus private (owner asked for public, low-fee universities only, 2026-11-01). Reason: "Tuition varies" is 210 of 693 programs (TUM, FAU, Stuttgart among them) and is exactly what a non-EU applicant must check, so dropping it at pull time would hide real options. The fee band and "public" are tags the app filters on later. Measured on the list: 404 "No tuition fees", 210 "Tuition varies", 79 with a stated amount (750 or more), none between 1 and 500. DAAD does not say public or private (only university, applied sciences), so "public" needs its own source and field; about 30 look private by name (SRH, Fresenius, ISM, Frankfurt School, Hertie...), a rough guess only.
- The owner's browser assistant produced a filtered list (428 programs) at the same time; it agrees with ours (418 of its programs are in our 693, plus 10 Mathematics and Statistics programs, now in `EXTRA_IDS`). Its `track` labels and its "Bavaria/BW may charge" note are guesses and are not used.
- This pull is final for DAAD (one edition a year, re-pull each August) but only the first layer overall: DAAD pages skip grade limits, document lists and regulations, which come from the university sites (GM-30, GM-31).

## GM-28b DAAD import
- **Plain code, no AI, for the DAAD pages.** The 716 pages share 20 labelled fields, so a parser (cheerio, `src/daad/daad.parser.ts`) reads them exactly and a test can check it. The AI is kept for the free text on university sites (GM-31), where plain code cannot work. Reason: the same input must always give the same record, and a wrong fact costs more than a missing one.
- **The board has no ticket for this, so it is GM-28b** (like 13b, 18b, 26b). GM-29 to GM-34 are the worker and LLM pipeline.
- **Hand-entered programs are never overwritten** (source `contentHash = 'manual-entry'`). Reason: OTH was researched from seven pages, and the DAAD summary would overwrite it with less.
- **Every quote is at most 300 characters and must be found in the page text**; the parser drops a fact whose quote is not found and reports it. When the amount sits late in a long text the quote is cut around the amount, not from the start (a quote that does not show the amount does not back it). Reason: GM-28's legal note (short quotes only), and the trust rule. Checked on all 716 pages: 732 stored amounts, every one inside its quote.
- **Applicant groups:** "all countries" is `all`; "EU countries" with "non-EU countries" is `all`; extra countries named after a group (Switzerland, United Kingdom, Iceland...) are ignored, because they do not change which side of the EU line Egypt is on. "0 EUR" for a group is `no` tuition for that group.
- **Semester contribution:** one amount is stored only when the text says it is per semester; a per-year or unclear amount is `unknown`; several amounts mean "charged, no single amount". "Included in tuition" is `unknown`. Reason: a wrong amount is worse than none.
- **Language rows:** "No minimum" is `no`; "B2 required, please provide an official language certificate" is `yes` and checkable; "recommended", "proof via placement test or interview", "no proof required" and "No minimum (proficiency assessment...)" are `yes` but NOT checkable. Reason: the engine fails a student on a checkable level, and it must not fail one on something that is only recommended or proved another way. The certificate list is kept as DAAD gives it ("e.g." means examples), which the engine already treats as "other tests: unknown", never "failed".
- **Application route:** uni-assist in the text or the link means `uni_assist`; e-mail with no website and no uni-assist means `direct`; anything else (510 of 716 programs say only "Please check this website") stays `unknown`. Reason: that website could still send the student to uni-assist, and a wrong `direct` would hide the VPD steps. The checklist keeps showing both paths for those until the university pages are read (GM-30).
- **Deadlines:** a window or an "until" date is read as month and day (the year is dropped, deadlines repeat every year). Anything else (a single date, free text, "Please visit...") becomes a row with no dates and the sentence as the quote, one per start term, so the link and the route still reach the student. "No deadline listed" gives no row.
- **GRE and grades are not read.** If the admission text mentions a GRE or a grade, the import adds an `unknown` requirement row flagged `mentionedOnPage` with that sentence as the quote, and the engine answers with the new code `mentioned_on_page` ("the page mentions this, but we have not read it closely yet"). Reason: without it a program that does state a grade limit would say "the program does not state this", which is wrong. Reading the number is GM-31, and a wrong `not_met` on the grade is the worst mistake the engine can make.
- **Topics come from DAAD's own filters, not the detail pages** (`pull:daad -- --tags`, 43 requests: 25 areas, 14 CS subjects, 4 institution types, each count checked against the filter tree). The list's `subject` field is not enough: it says "Psychology" for some CS programs. A program in both Computer Science and Engineering (58) gets one category from its main subject (4 become CS, 54 Engineering) and keeps the specialties of both, so the field-fit ordering still works. **Limit:** those 54 do not show under the Computer Science category filter. The 23 extra programs are Computer Science with no area; 16 programs in all have the specialty "Other". "Universities of fine arts" (1 program) is type `unknown`, because we have no value for it.
- **University = name + city.** Reason: the same name can appear in two cities, and the card shows the city. 196 university rows for 150 names.
- **Verification:** every imported program is `unverified` and `requirementsCheckedAt` stays empty, so "not stated" is never turned into "not required". Reason: DAAD summaries skip things (GM-26b).
- **Result of the first import (2026-11-01):** 711 created, 5 skipped (hand-entered), 0 failed, 0 parser problems, 18 seconds. Run twice: identical row counts, the same 716 program ids, no orphan Source rows. Egyptian tuition is known for 646 of 716 programs (421 none, 225 an amount), 70 are "Varied". Routes: 189 uni-assist, 17 direct, 510 unknown.
- **Fees for Egyptians (web):** the program page now shows only the non-EU fee rows, else the "all" rows (`egyptianFees`, the same rule as `egyptianDeadlines`), and says "Not known yet for applicants from outside the EU" when none applies. Reason: with the import, many programs carry an EU price next to a non-EU one, and the old page listed both without a label.
- **Matching is paged.** `POST /matching` takes `status`, `page` and `limit` (default 20, max 50); without a status each group returns its first page, and `totals` always has the full sizes. Every program is still matched on every request, only the answer is cut. Measured on 716 programs: 1,853,750 bytes and about 160 ms before, 56,780 bytes and about 100 ms after. The page shows "Showing 20 of 715" and "Show 20 more", and starts again at 20 when the profile changes. A page number needs a status (400 otherwise), because a page of nothing in particular means nothing.
- **E2E tests have their own database** (`<dev name>_test`, `npm run test:db:setup`). Reason: they expect exactly the 5 hand-entered programs, and the dev database now holds 716. The setup script and the jest setup file both derive the name by adding `_test`, and the script refuses any name that does not end in `_test`, because the seed wipes every table.
- **Build bug found and fixed:** `tsconfig.build.json` did not exclude `scripts/`, so since GM-28 `nest build` compiled `scripts/pull-daad.ts` too and moved the output to `dist/src/main.js`. `npm run start`, `start:dev` and `start:prod` still run `dist/main`, an old build, so a dev server could keep serving old code (it had no `/matching`). `scripts` is now excluded.
- **Not done, on purpose:** grade, GRE and degree-field values (GM-31), the university pages (GM-30), a VPD field, a public or private tag and a fee filter, Arabic text for the new "mentioned on page" message, a program that left DAAD (reported in the import report, not deleted).

## GM-28c Degree credits as a note
- **Degree credits are a "Check yourself" note on the card and never decide the group (owner, 2026-11-01).** New outcome `check_yourself`: `statusOf` ignores it, so it can neither hold a program back nor fail it. Reason: only the student can compare their transcript with the minimum, and a row nobody can answer should not block Eligible. A row saying credits are not required stays a plain Met.
- **"Eligible" now means "every requirement we can check is met".** The group's text says so and points at "Check yourself". Cost: a student who is short on credits can see Eligible, so the note sits above the Met rows and shows the numbers and the source, and the page already says only the university decides.
- **Rejected: a "how many years was your bachelor?" question.** I was not certain that 4 years always reaches 180 ECTS, and it cannot answer a 210 minimum or a per-subject rule. Measured on the 716 saved pages: 310 mention a credit number, 201 a total minimum (180, 210 or 240), about 124 look like per-subject rules (a rough text search).
- **Parked: a transcript helper (owner's idea), after GM-31.** The student gives the course list with credit hours and the app compares it with the program's rules. It needs the per-subject rules extracted first (GM-31), a verified credit-hour to ECTS rule (we hold none), a course-to-subject mapping, and safe handling of personal data. When built it is a helper ("about 25 of 30 in mathematics"), never a decider, because a wrong conversion would be a false "Not met".
- **The degree-field row stays "check manually".** It decides whether the program fits the student at all, so making it a note would put hundreds of programs in Eligible falsely.
- **This unlocks only OTH today:** it is the only program with a credits row and the only one read in full. The others stay Partially eligible on degree field, GRE and grade until GM-31. A `kind: 'ects'` row that GM-31 extracts becomes a note with no engine change.

## Matching 0c (a): what is still open on a program
- **Presentation only: the three groups and every status stay exactly as the engine gives them (owner, 2026-11-02).** "Partially eligible" mixed three cases that the reason codes already separate, so each program now carries `openItems` (counts of `unknown` reasons): **on your side** (grade, GRE, specialty, language test: you can add or get it), **the program doesn't state** (`not_stated`: ask the university), **to read yourself** (the page has it but we cannot compare it). Reason: with 714 programs in one group a student could not tell which ones are one answer away.
- **Light version chosen over real sub-groups or filter chips.** A "Still open: ..." line on each card and an order inside the group. Sub-groups would need a rule for programs with mixed cases; chips need a new query parameter. Cheap to add later because `openItems` is already in the answer.
- **Order inside a group: fewest things only the university can settle first (ask + read), then fewest on your side, then closest field, then name.** Before, field fit came first. Reason: the closest field with four open questions is less useful than a slightly further field you can finish alone. Applies to all three groups; it never moves a program between groups.
- **`gre_missing` and `no_certificate` count as "on your side"** although the student may have to take the test, not only type it. Reason: it is the student's side, not the university's. The label says "on your side", not "fill in".
- **A full `Record<ReasonCode, ...>` classifies every code**, so a new reason code does not compile until someone decides which case it is. `check_yourself` notes (degree credits) are never open: they never hold a program back.
- **Real data, 2026-11-02: the "only wait for your answers" count is tiny today** (1 with no English test entered: OTH; 0 with IELTS 7), because nearly every imported program has 1 to 2 "program doesn't state" and 1 to 2 "read yourself" rows. The line and the order still help (3 or 4 open items instead of an undifferentiated list), but the count only grows when GM-31 reads grade, GRE and degree field. Not a bug.
- **Not done:** Arabic text for the labels, sub-group sections or chips, a "fill in your profile" link per kind.

## GM-29 Worker skeleton
- **Queue: pg-boss, stored in our PostgreSQL.** The board said "cron or BullMQ". Reason: GM-30 needs jobs that survive a crash, retries with growing pauses, a queue we can read ("done, waiting, stuck") and one-job-per-key (later per website). pg-boss does all of that with the database we already run; BullMQ would add Redis (a second container and a second place where job state lives) and node-cron has none of it. Cost: pg-boss creates its own `pgboss` schema, which Prisma migrations do not manage; do not touch it by hand. Version 12.38.0 (checked on npm 2026-11-02).
- **The worker is a plain TypeScript process, not NestJS, and uses ESM with Vitest.** Reason: it has no web server, and pg-boss 12 is ESM-only, which Jest (the API's test tool) cannot load without workarounds. Vitest is the tool `web/` already uses. Cost: `worker/` is the one folder with a different module style (`.js` endings in imports).
- **A job is one file exporting a `JobDefinition` (name, handler, optional cron, optional queue settings), plus one line in `jobs/index.ts`.** Reason: GM-30 adds `fetch-page` without touching the runner. A handler that throws means "retry"; the runner logs the failure and rethrows so pg-boss retries.
- **Retry defaults set now: 5 retries, 30 s then doubling, 10 minutes before a hung job is failed.** Reason: these are one config line and every later job needs them. Per-website pacing, failure classes (blocked, needs login, not found) and the visible queue are GM-30.
- **Starting the worker is safe to repeat:** queues are created if missing and updated to match the code, a schedule is stored once per queue name, and waiting jobs stay in the database. Tested against the real database (retry, failed after the limit while the worker lives, a job queued while the worker was off, two starts leave one schedule).
- **The integration test uses its own throw-away schema (`pgboss_test_<random>`) in the dev database and drops it afterwards.** Reason: it must not touch the real `pgboss` tables. It runs locally only (`npm run test:integration`), like the API e2e tests; CI runs the unit tests.
- **Not done, on purpose:** Prisma in the worker (GM-30 decides whether to share `api/src/generated`), a Docker image for the worker, a screen for the queue.
