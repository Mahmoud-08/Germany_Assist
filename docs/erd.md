# Germany_Assist: data model (ERD v0.17)

Status: December 2026. Changes from v0.16 (GM-43): no table or column change; the `PROGRESS` table (profile + step, `completed_at`) is now used. The API talks about steps by `key`, not by id. Earlier note, changes from v0.15 (GM-65): no table or column change, only more keys inside `Step.details` (`places`, `links`, `linksKind`, `costSource`, `estimatedDaysSource`) and `Document.details` (`whereToGet`); see Rules. Changes from v0.14 (GM-28d): `PROGRAM.delisted_at` (DAAD no longer lists the program: hidden, never deleted) and two new tables, `DAAD_SYNC_RUN` (one row per DAAD sync run, also refused and failed ones) and `DAAD_CHANGE` (one row per change a run found, applied or pending for a person); see Rules. Changes from v0.13 (GM-31): two new tables, `EXTRACTION` (one run of the LLM extraction for one program, unique on program plus input hash) and `EXTRACTED_FACT` (one quote-checked fact of that run, pointing at the `PAGE_VERSION` it quotes); see Rules. Changes from v0.12 (GM-30b): new table `PAGE_LINK` (one row per "this page linked to that page and we followed it", unique per pair), `PAGE.depth` (0 = program website, 1 and 2 = found by following links), and two new `failure` values, `pdf_no_text` and `pdf_unreadable` (see Rules). Changes from v0.11 (GM-30): two new tables, `PAGE` (one row per fetched web address, with its fetch status and failure class) and `PAGE_VERSION` (one row per distinct page text, unique on page plus content hash); `SOURCE` is unchanged (see Rules). Changes from v0.10 (GM-26d): no table change; the profile's field of study has two levels (`fieldCategory`, then the optional `field`), and the `academic_background` value gets `boardDecides` and `kind: 'ects'` (see Rules). Changes from v0.9 (GM-26c): `Program.steps_checked_at` and `Program.steps_sources`, the second of two checks (see Rules). Changes from v0.8 (GM-26b): `Program.requirements_checked_at` and `Program.requirements_sources` (see Rules). Changes from v0.7 (GM-22): no table change, only the agreed shape of `UserProfile.certificates` and `grading_system` (see Rules). Changes from v0.6 (GM-18b): `Step.where_ar` (Egyptian place in Arabic) and `Document.details` (JSONB). Arabic text lives in `details.ar` on both. Changes from v0.5 (GM-17): `Step.key` and `Document.key`, stable unique names (e.g. `s4_foreign_ministry`) so the content importer can match a file entry to its row. Changes from v0.4 (found by entering 4 real DAAD pages): `Fee.applicant_group` (OTH charges non-EU applicants only), `Fee.is_approximate` ("about 350 EUR"), `Deadline.closes_month/closes_day` optional (some pages only link to a deadline page, the row then carries the apply link), `Program.area_of_study` (DAAD level between subject group and subject), `University.type` gets `research_institute`. Changes from v0.3: `University.type` (university or applied_sciences), `Step` cost range (`cost_min`, `cost_max`, `cost_currency`), and `UserProfile` gets `university`, `graduation_status`, `graduation_date`. Also: `Program.daad_ref` is unique and `edition` is the yearly DAAD release the row came from. Changes from v0.2: DAAD subject taxonomy (`subject_group` + `subjects`), and application route and link moved onto `Deadline` because many programs use a different route for EU and non-EU applicants.

```mermaid
erDiagram
  UNIVERSITY ||--o{ PROGRAM : offers
  PROGRAM ||--o{ FEE : has
  PROGRAM ||--o{ REQUIREMENT : has
  PROGRAM ||--o{ DEADLINE : has
  PROGRAM }o--o{ DOCUMENT : requires
  DOCUMENT }o--o{ STEP : "obtained via"
  STEP }o--o{ STEP : "depends on"
  SOURCE ||--o{ PROGRAM : backs
  SOURCE ||--o{ FEE : backs
  SOURCE ||--o{ REQUIREMENT : backs
  SOURCE ||--o{ DEADLINE : backs
  SOURCE ||--o{ DOCUMENT : backs
  SOURCE ||--o{ STEP : backs
  PAGE ||--o{ PAGE_VERSION : "has versions"
  PAGE ||--o{ PAGE_LINK : "links to"
  PROGRAM ||--o{ EXTRACTION : "was read in"
  EXTRACTION ||--o{ EXTRACTED_FACT : holds
  PAGE_VERSION ||--o{ EXTRACTED_FACT : "is quoted by"
  DAAD_SYNC_RUN ||--o{ DAAD_CHANGE : finds
  PROGRAM ||--o{ DAAD_CHANGE : "changed by"
  APP_USER ||--o| USER_PROFILE : owns
  USER_PROFILE ||--o{ SHORTLIST : saves
  PROGRAM ||--o{ SHORTLIST : "saved in"
  USER_PROFILE ||--o{ PROGRESS : tracks
  STEP ||--o{ PROGRESS : "done in"
  USER_PROFILE ||--o{ REPORT : files
  APP_USER ||--o{ SESSION : "logged in as"

  UNIVERSITY {
    uuid id PK
    string name
    string city
    string website
    enum type
  }
  PROGRAM {
    uuid id PK
    uuid university_id FK
    uuid source_id FK
    string daad_ref
    string edition
    string name
    string degree_type
    string subject_group
    string area_of_study
    string[] subjects
    string[] teaching_languages
    string[] study_modes
    string[] start_terms
    int duration_semesters
    string official_url
    enum verification_status
    datetime requirements_checked_at
    string[] requirements_sources
    datetime steps_checked_at
    string[] steps_sources
    datetime delisted_at "null = listed on DAAD"
    jsonb extra
  }
  FEE {
    uuid id PK
    uuid program_id FK
    enum kind
    decimal amount
    string currency
    bool is_approximate
    enum applicant_group
    enum per
    string valid_for
    enum status
    uuid source_id FK
    timestamp last_verified_at
  }
  REQUIREMENT {
    uuid id PK
    uuid program_id FK
    enum type
    jsonb value
    enum status
    bool is_checkable
    uuid source_id FK
    timestamp last_verified_at
  }
  DEADLINE {
    uuid id PK
    uuid program_id FK
    enum intake
    enum applicant_group
    int opens_month
    int opens_day
    int closes_month
    int closes_day
    enum application_route
    string application_url
    uuid source_id FK
  }
  SOURCE {
    uuid id PK
    string url
    text quote
    timestamp fetched_at
    string content_hash
  }
  PAGE {
    uuid id PK
    string url UK
    string host
    enum status "queued, fetched, failed"
    enum failure "nullable"
    string failure_detail
    int attempts
    timestamp last_attempt_at
    timestamp last_fetched_at
    string final_url
    int depth "0 program website, 1 and 2 followed"
    timestamp created_at
  }
  PAGE_LINK {
    uuid id PK
    uuid from_page_id FK
    uuid to_page_id FK "unique with from_page_id"
    string label
    int score
  }
  PAGE_VERSION {
    uuid id PK
    uuid page_id FK
    string content_hash "unique with page_id"
    string title
    text text
    jsonb links
    string content_type
    int http_status
    bytes raw_gzip
    timestamp fetched_at "first seen"
    timestamp last_seen_at
  }
  EXTRACTION {
    uuid id PK
    uuid program_id FK
    enum status "succeeded, failed"
    string input_hash "unique with program_id"
    int prompt_version
    string model "who answered"
    uuid_array page_version_ids "what was sent, in order"
    jsonb pages_skipped "page, reason"
    int input_tokens
    int output_tokens
    int cache_read_tokens
    decimal cost_usd
    int attempts
    string error "why a run failed, never the invalid answer"
    jsonb facts_dropped "count per reason"
    timestamp created_at
    timestamp finished_at
  }
  EXTRACTED_FACT {
    uuid id PK
    uuid extraction_id FK
    uuid program_id FK
    enum topic "english, german, grade, gre, degree_field, ects, application_route, document"
    enum status "yes, no, unknown"
    jsonb value "the shape the matching engine reads"
    text quote "found in the stored page text"
    uuid page_version_id FK
    int pdf_page "nullable"
    string note
  }
  DAAD_SYNC_RUN {
    uuid id PK
    enum kind "list, pages"
    enum status "accepted, refused, failed, dry_run"
    datetime started_at
    datetime finished_at
    jsonb counts
    string[] refusals
    string snapshot_dir "folder under _inbox/daad/runs"
  }
  DAAD_CHANGE {
    uuid id PK
    uuid run_id FK
    string daad_ref
    uuid program_id FK "nullable: kept when the program is deleted"
    enum kind "new, removed, returned, changed"
    enum status "applied, pending, dismissed"
    jsonb changes "field, before, after"
    string reason "why it is pending"
    datetime created_at
    datetime decided_at
  }
  DOCUMENT {
    uuid id PK
    string key UK
    string name
    enum needs_translation
    enum needs_attestation
    text notes
    uuid source_id FK
  }
  STEP {
    uuid id PK
    string key UK
    string title
    jsonb details
    int estimated_days
    decimal cost_min
    decimal cost_max
    string cost_currency
    int phase_order
    uuid source_id FK
    timestamp last_verified_at
  }
  APP_USER {
    uuid id PK
    string username UK
    string password_hash
    string google_id UK
    string recovery_code_hash
    enum role
    timestamp created_at
    timestamp updated_at
  }
  SESSION {
    uuid id PK
    uuid user_id FK
    string token_hash UK
    string previous_token_hash
    timestamp rotated_at
    timestamp expires_at
    timestamp created_at
  }
  USER_PROFILE {
    uuid id PK
    uuid user_id FK,UK
    string degree
    string field_category
    string field
    string university
    enum graduation_status
    date graduation_date
    string grading_system
    decimal gpa
    decimal min_pass_grade
    jsonb certificates
    enum taught_in_english
    enum gre_status
    enum target_intake
    jsonb preferences
  }
  SHORTLIST {
    uuid profile_id PK,FK
    uuid program_id PK,FK
    timestamp created_at
  }
  PROGRESS {
    uuid profile_id PK,FK
    uuid step_id PK,FK
    timestamp completed_at
  }
  REPORT {
    uuid id PK
    uuid profile_id FK
    string target_type
    uuid target_id
    text message
    enum status
  }
```

## Proposed enum values (adjust while writing the Prisma schema)

- `status` (Requirement, Fee): yes, no, unknown
- `needs_translation`, `needs_attestation` (Document): yes, no, unknown
- `intake`: winter, summer
- `applicant_group`: eu, non_eu, all
- `application_route`: uni_assist, direct, unknown
- `Fee.kind`: tuition, semester_contribution, application_fee, other
- `Fee.per`: semester, year, once
- `verification_status`: unverified, verified
- `Requirement.type`: english_level, german_level, academic_background, gpa, gre, other (to be extended)
- `Report.status`: open, resolved, rejected
- `University.type`: university, applied_sciences, research_institute, unknown (DAAD filter: University / University of applied sciences / Non-university research institute)
- `UserProfile.graduation_status`: graduated, final_year
- `UserProfile.gre_status`: reuses yes, no, unknown (values were never defined)

## Rules

- **Pages (GM-30).** `Page` is one web address, `PageVersion` one distinct text of it. The hash is of the extracted text, not the raw HTML (which changes on every load), and `(page_id, content_hash)` is unique: fetching an unchanged page again only moves `last_seen_at`. `Source` stays one row per citation (url + quote) and does not hold page text. GM-31 will link a `Source` to the `PageVersion` it quoted. A `#fragment` is dropped from the URL. `failure` is one of temporary, blocked, robots_disallowed, bad_certificate, needs_login, not_found, needs_browser, unsupported_type, too_large, pdf_no_text, pdf_unreadable. **Following links (GM-30b):** a page is a web page or a PDF (`content_type`; for a PDF `text` holds the text layer with a form feed between pages, `raw_gzip` the file). `PAGE_LINK` records which page linked to which, so one regulation linked from many programs is one `PAGE` with many links in; `PAGE.depth` is the smallest depth any program website reaches it by. A scanned PDF has a version (the file is kept, empty text) and the page is `failed` with `pdf_no_text`. The worker writes these tables with plain SQL; the schema and migrations stay in the api.
- **DAAD sync (GM-28d).** Every run takes a snapshot (`_inbox/daad/runs/`), diffs it against the ACCEPTED state (`_inbox/daad/list.json`, `tags.json`, `manifest.json`, `detail/`; what the database cites), checks guard rules, then applies. A failed guard means `refused` and nothing is written. Programs are never deleted by a sync: one that leaves DAAD gets `delisted_at` (hidden from the list and matching, its page still opens) and is shown again if it returns. A **protected** program (hand-entered, `verified`, or a check date set) is never changed by a sync; each change becomes a `pending` `DAAD_CHANGE`. A changed fact on a protected program can only be dismissed, never applied from DAAD (update it by hand). A difference that a person dismissed is not reported again. Deleting a program for good is a separate command (`daad:delete`) that needs `--confirm`, refuses ids that are in DAAD's filters right now and protected programs, and keeps its change history (`program_id` becomes null).
- **Extraction (GM-31).** `EXTRACTION` is one run for one program: the pages sent (`page_version_ids`, in order, with the ones left out under `pages_skipped`), the model that answered, tokens and dollar cost, and `attempts`. `(program_id, input_hash)` is unique, and the hash covers the instructions, the model and the exact page versions, so the same input is never paid for twice. An invalid answer (not JSON, wrong shape, cut off) is asked again once, then stored as `failed` with the reason and **no facts**; the invalid text itself is never stored. `EXTRACTED_FACT` holds only facts whose schema rules passed and whose quote was found, letter by letter, in the stored text of the page it names (a hyphen plus line break from a PDF is ignored). `value` uses the shapes the matching engine reads (`cefr`/`accepted` for languages, `worstAllowedGermanGrade`, `acceptedFields` and `boardDecides`, `kind: 'ects'`) plus `listIsExhaustive` for language and degree-field lists. **Nothing here reaches a student:** no screen or matching code reads these tables until the review queue (GM-34) turns them into candidates. Applying them needs rules this version does not have: merge the facts of one page and topic, prefer the newest binding regulation, never read an open list as "Not met" (treat it like "the board decides"), and ignore a number that is for German applicants only. `SOURCE` is still not linked to `PAGE_VERSION`; that link comes with GM-34.
- A program has two checks, each a date plus the pages read (the sources are never empty when the date is set; null date = not done). **Matching check** (`requirements_checked_at`, `requirements_sources`), about what the student HAS: every source that can hold the matching requirements (English, German, grade, GRE, degree field) was read in full, not only the DAAD summary. Null: a requirement with no `Requirement` row is **unknown**. With a date: it is **not required** (matching code `not_listed`), because a requirement list names what you need. A row with status `unknown` stays unknown either way. **Steps check** (`steps_checked_at`, `steps_sources`), about what the student DOES: the same for the application steps (documents, tests, essay, interview, VPD, deadlines). It never affects matching. **"Fully checked" is both dates set** and is derived, never stored. Things still unsettled about the steps live in `Program.extra.openQuestions` (a list of sentences) and never block matching. The seed only sets a check from hand-entered research.
- Grade requirements are always stored as German grades (1.0 is best, a higher number is worse): `Requirement.value` for `gpa` is `{ "worstAllowedGermanGrade": 2.5 }`. The student grade is converted to the German scale at intake (GM-24), so matching compares one scale only. A German-to-Egyptian conversion is not needed for matching and may come later for display.
- A deadline row may have no dates (`closes_*` empty): it means "dates not stated, see the link". Never invent them.
- `Fee.applicant_group` works like `Deadline.applicant_group`: Egyptian applicants use the `non_eu` fee row, or the `all` row if there is none.
- Every factual row has a `source_id` that is not null.
- Unknown is a real value: nothing is guessed.
- Fields used for filtering (duration, start terms, languages, subjects, fees) are real columns. Details that are only displayed live in JSONB.
- Deadlines are month and day windows with no year. The real date is computed from the intake year the student targets.
- Egyptian applicants use the `non_eu` deadline row, or the `all` row if there is no `non_eu` row.
- A requirement with `is_checkable = false` (free text) is shown to the student as "check manually" and is never auto-evaluated.
- Steps and documents are written in `app/api/content/*.yaml` and synced into the database by `npm run import:content`, matched by `key`. The key never changes once chosen; renaming it deletes the old row and creates a new one.
- JSONB is used in: `Program.extra`, `Requirement.value`, `Step.details`, `Document.details`, `UserProfile.certificates`, `UserProfile.preferences`.
- **Where to go and how to get it (GM-65).** `Step.details.places[]` are buildings: `name`, `name_ar`, `map_url` (the Google Maps listing; no typed addresses; without it, `ask` says who to ask), optional `hours` and a `source` each. `Step.details.links[]` are pages to open (`checked_at` missing = not opened by us), headed by `linksKind` (`booking`, `official`, `provider_examples`). `costSource` and `estimatedDaysSource` exist only when that one number comes from somewhere else than the step's own source. `Document.details.whereToGet` is `{ office, how?, source? }`; missing means not known, and only self-evident ones have no source.

- `UserProfile.grading_system` is `gpa_4` (0 to 4) or `german` (1.0 best to 5.0, 4.0 is the worst pass, for universities that already grade the German way); `gpa` is stored as entered. `certificates` is `{ english?: { test, score?, cefr? }, german?: { test, score?, cefr? } }`; tests are ielts, toefl_ibt, other (English) and goethe, telc, testdaf, dsh, other (German). Score scales are in `app/api/src/profile/profile.rules.ts` and still need checking against each test's official site. `cefr` uses the same key as `Requirement.value.cefr`. Profiles are validated by `POST /profile/validate` (stateless) and stored per account by `PUT /me/profile` (GM-42, same rules).

- A `Requirement.value` of type `academic_background` may carry `acceptedFields`, a list of specialties from the profile's field list. The matching engine checks the student's specialty against it only when the row is `is_checkable`; free-text rows stay "check manually". With `boardDecides: true` (the program's examination board decides about comparable degrees) a specialty that is not on the list is "not known yet", never a no. A separate `academic_background` row with `kind: 'ects'` (`minimumEcts`, `usualEcts`) holds the credits a degree needs; matching shows it as its own "Degree credits" row, always "check yourself", because the profile does not ask for credits. The profile's field of study has the same two levels as programs: `fieldCategory` (Computer Science, Engineering, Other; required) and `field`, a specialty inside that category (optional). Both come from `taxonomy.ts`, which derives them from DAAD's subject group, area and subject.
- An `english_level` `value` may carry `moiAccepted: true`: the program takes a medium-of-instruction letter instead of an English test. The student's side is the profile answer `taughtInEnglish` (yes / no / unknown: was the bachelor taught in English), validated by `POST /profile/validate`; since GM-42 it is the column `taught_in_english` (a yes / no / unknown answer used by matching, so a real column). No row uses `moiAccepted` yet: set it only from the program's own page, with a quote.

- **Accounts (GM-41).** `APP_USER` (the table is `app_user`: `user` is a reserved word in PostgreSQL) has a `username` (stored lowercased, `^[a-z0-9_]{3,30}$`, unique), and a `password_hash` (argon2id PHC string) and/or a `google_id` (Google's `sub`); one of them is always set. No email is stored, so a forgotten password can't be reset. `SESSION` is one logged-in browser: the refresh token lives only in the user's httpOnly cookie, the table keeps its SHA-256, and deleting the row (logout) kills it. Sessions are deleted with their user. `APP_USER` owns one `USER_PROFILE` since GM-42 (see below). The seed does not wipe these tables (accounts are user data, not content).
- **Account security (GM-57).** `APP_USER.recovery_code_hash` is the SHA-256 of the recovery code (80 random bits, shown once at sign-up and after each use); null for Google-only accounts and for accounts made before GM-57 until they make one. `APP_USER.role` is the enum `role` (`user` default, `reviewer`, `admin`), changed only from the command line and read from the database on every request that needs it. `SESSION` rotates: each refresh replaces `token_hash` with the hash of a new token and keeps the old one in `previous_token_hash` with `rotated_at`; the old one still works for 30 seconds (two tabs), after that it counts as theft and every session of that user is deleted. Expired sessions are deleted by an hourly job. Deleting an account deletes its sessions, profile and checklist (cascade).
- **Account data (GM-42).** `USER_PROFILE.user_id` is a unique foreign key to `APP_USER` (null only for rows made before accounts; deleting the account deletes the profile and, through it, the shortlist). One profile per account, created on the first save or the first checklist add. `PUT /me/profile` replaces every column in one go, so an answer the student removed is cleared. A missing answer is NULL and comes back as a missing key: `gre_status` is nullable (it used to default to `unknown`) so "not answered" is never turned into "unknown". `field_category`, `min_pass_grade` and `taught_in_english` are real columns because matching reads them; `english` and `german` are inside `certificates`, `languageOfInstruction` inside `preferences`. `SHORTLIST.created_at` keeps the order programs were added; at most 20 per account (the API answers 409). All `/me/*` queries filter on the user id from the access token, never on an id from the request.
- **Progress (GM-43).** `PROGRESS` holds one row per ticked step per account (through the profile row), with `completed_at`. It belongs to the account and the step, not to a program, so a step two programs need is ticked once. Removing a program from the checklist leaves the tick (it is just not counted); deleting the account deletes it. `PUT/DELETE /me/progress/:stepKey` take the step's `key`; an unknown key is a 404. The percentage counts only `required` steps, never `conditional` ones, and a group of alternatives (`Step.details.chooseOne`, from `choose_one` in the YAML) counts as one step; the API refuses to tick a second step of the same group (409). The counting is in the web, `lib/progress-math.ts`.

## Not in this version

A "verified by" field (GM-36, can now point at `APP_USER`), the review queue and candidate status (GM-34; GM-31 only stores what was read), Arabic translations (Sprint 8), general cost-of-living content.
