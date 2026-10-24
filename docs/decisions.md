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
