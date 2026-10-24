# Progress

Last updated: 2026-10-24

## Done (merged to main)
- GM-01 repo and structure, GM-02 one-page spec
- GM-04 NestJS API scaffold: `/health`, env validation at startup, global ValidationPipe (PR #2)
- GM-05 React scaffold (PR #3), GM-07 CI (PR #4), GM-06 ERD v0.3 (PR #5)

## In progress
- GM-03 local database on `feat/gm-03-local-db`: Docker Desktop installed, `compose.yaml` with `pgvector/pgvector:0.8.7-pg17-trixie` on port 5433 (5432 is taken by native Windows Postgres), `.env.example`, `scripts/db-reset.ps1`. Needs: commit, PR, merge commit.

## Next
1. GM-08 Prisma setup and first migration (University, Program, Source), written by me from the ERD.

## Open decisions and notes
- Scope: all CS and engineering programs (not 30), shown as unverified until reviewed. Target 2 to 3 months, realistic 3 to 4. Track real hours per ticket.
- GM-28 (can we pull DAAD data, what do the terms allow) stays in Sprint 4 but decides whether "all programs" is feasible. Flag it again before Sprint 4.
- `web/` has no Prettier yet. Line-ending (LF/CRLF) noise on Windows is unresolved; a `.gitattributes` or Prettier `endOfLine` decision is pending.
- DAAD program pages seen so far have no GPA minimum, GRE, or document list; those come from university sites.
- The sprint board PDF mentioned in CLAUDE.md is not in `docs/`.
