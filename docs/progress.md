# Progress

Last updated: 2026-10-24

## Done on branch `feat/gm-11-seed` (needs PR and merge)
- GM-11 seed script: 5 real DAAD programs (BTU Cottbus, Bonn, HHU Duesseldorf, OTH Amberg-Weiden, Deggendorf), every fact with its own source quote, `npm run seed` rebuilds from scratch. Schema reached ERD v0.5 while entering real data.
- Still to confirm by hand: HHU semester fee (page says both 300 and 350 EUR, 350 is stored).

## Done (merged to main)
- GM-01 repo and structure, GM-02 one-page spec
- GM-04 NestJS API scaffold: `/health`, env validation at startup, global ValidationPipe (PR #2)
- GM-05 React scaffold (PR #3), GM-07 CI (PR #4), GM-06 ERD v0.3 (PR #5)
- GM-03 local database: Docker Compose, `pgvector/pgvector:0.8.7-pg17-trixie` on port 5433, `scripts/db-reset.ps1` (PR #6)
- GM-08 Prisma 7.10.1 (pinned) with the whole ERD modelled: 3 migrations in `api/prisma/migrations/` (PR #7 and a follow-up making `Program.daad_ref` unique)

## Next
1. Merge the GM-11 PR.
2. GM-12 Programs API: GET /programs with filters (field, language, intake) and pagination, GET /programs/:id, DTOs and validation. Also needs PrismaService wired into Nest and DATABASE_URL in env validation.
3. GM-13 list page, GM-14 detail page, GM-15 first tests.

## Open decisions and notes
- Scope: all CS and engineering programs (not 30), shown as unverified until reviewed. Target 2 to 3 months, realistic 3 to 4. Track real hours per ticket.
- GM-28 (can we pull DAAD data, what do the terms allow) stays in Sprint 4 but decides whether "all programs" is feasible. Flag it again before Sprint 4.
- `web/` has no Prettier yet. Line-ending (LF/CRLF) noise on Windows is unresolved; a `.gitattributes` or Prettier `endOfLine` decision is pending.
- DAAD program pages seen so far have no GPA minimum, GRE, or document list; those come from university sites.
- Schema choices to revisit: `gre_status` reuses `YesNoUnknown` (ERD never listed its values); no unique constraint on Deadline rows; list columns (`subjects`, etc.) use an empty list for "no info".
- Postgres is also installed natively on Windows (port 5432). Our container uses 5433 to avoid the clash.
- Board and vision PDFs are now in `docs/` (`sprint-board.pdf`, `vision.pdf`).
- Board vs ERD gaps to settle before the tickets that need them: Step has no cost column (GM-10 and the checklist UI want cost); UserProfile has no university or graduation status (GM-22); no field records who verified a row (GM-36).
