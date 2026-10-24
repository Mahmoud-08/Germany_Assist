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

- DB container is exposed on port 5433, not 5432: Postgres is already installed on Windows and uses 5432, so two databases on one port would clash or connect me to the wrong one.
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
