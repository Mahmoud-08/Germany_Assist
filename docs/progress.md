# Progress

Last updated: 2026-10-25

## Done on branch `feat/gm-12-programs-api` (needs PR and merge)
- GM-12 Programs API: `GET /programs` (filters `field`, `language`, `intake`, paging) and `GET /programs/:id` with sources on every fact. PrismaService in Nest, `DATABASE_URL` validated, `prisma generate` in CI, shared `app.setup.ts`. 21 unit tests and 17 e2e tests pass locally. Details in `api/README.md`.

## Done (merged to main)
- GM-11 seed script: 5 real DAAD programs, every fact with its own source quote (PR #11)
- GM-01 repo and structure, GM-02 one-page spec
- GM-04 NestJS API scaffold: `/health`, env validation at startup, global ValidationPipe (PR #2)
- GM-05 React scaffold (PR #3), GM-07 CI (PR #4), GM-06 ERD v0.3 (PR #5)
- GM-03 local database: Docker Compose, `pgvector/pgvector:0.8.7-pg17-trixie` on port 5433, `scripts/db-reset.ps1` (PR #6)
- GM-08 Prisma 7.10.1 (pinned) with the whole ERD modelled: 3 migrations in `api/prisma/migrations/` (PR #7 and a follow-up making `Program.daad_ref` unique)

## Next
1. Merge the GM-12 PR.
2. GM-13 Program list page (cards, filters, loading and error states) on top of `GET /programs`.
3. GM-14 Program detail page, GM-15 first tests and a CI test job.

Workflow from GM-12 on: every ticket starts in plan mode, Claude implements and explains, the user reviews, then a new chat for the next ticket.

## Open decisions and notes
- Scope: all CS and engineering programs (not 30), shown as unverified until reviewed. Target 2 to 3 months, realistic 3 to 4. Track real hours per ticket.
- GM-28 (can we pull DAAD data, what do the terms allow) stays in Sprint 4 but decides whether "all programs" is feasible. Flag it again before Sprint 4.
- Still to confirm by hand: HHU Duesseldorf semester fee (page says both 300 and 350 EUR, 350 is stored).
- Lint noise: `npm run lint` uses `--fix` and rewrites CRLF files on Windows, and 3 old files (`app.module.ts`, `env.validation.ts`, `main.ts`) show `Delete ␍` errors locally. Decide a `.gitattributes` (`* text=auto eol=lf`) or Prettier `endOfLine` setting. CI on Linux is unaffected.
- `page=abc` gives two messages (not less than 1, and not an integer): fine, but could be tidier.
- `web/` has no Prettier yet. Line-ending (LF/CRLF) noise on Windows is unresolved; a `.gitattributes` or Prettier `endOfLine` decision is pending.
- DAAD program pages seen so far have no GPA minimum, GRE, or document list; those come from university sites.
- Schema choices to revisit: `gre_status` reuses `YesNoUnknown` (ERD never listed its values); no unique constraint on Deadline rows; list columns (`subjects`, etc.) use an empty list for "no info".
- Postgres is also installed natively on Windows (port 5432). Our container uses 5433 to avoid the clash.
- Board and vision PDFs are now in `docs/` (`sprint-board.pdf`, `vision.pdf`).
- Board vs ERD gaps to settle before the tickets that need them: Step has no cost column (GM-10 and the checklist UI want cost); UserProfile has no university or graduation status (GM-22); no field records who verified a row (GM-36).
