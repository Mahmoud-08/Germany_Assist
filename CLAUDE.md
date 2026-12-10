# Germany_Assist

Guide app for Egyptian students applying to Master's programs in Germany: find programs, see exactly which documents and stamps are needed and how to get them in Egypt, follow the application route (uni-assist or direct), know the deadlines. Every fact shows its source and when it was last verified.

- v1 scope: Master's only, students in Egypt, CS and engineering programs (DAAD subject group "Engineering Sciences" plus the "Computer Science" subject). Goal is to cover all of them, shown as unverified until a human has checked them.
- Stack: NestJS (`app/api/`), React + Vite + TypeScript (`app/web/`), scraper (`scraper/`, background jobs: page fetching, PDFs, LLM extraction, the DAAD sync schedule), PostgreSQL + pgvector, Prisma. LLM extraction: Gemini free tier with the owner's key (GM-66; no billing, ever), Claude API optional.
- Repo: monorepo with two halves (GM-63): `app/` is the product (`app/api/`, `app/web/`), `scraper/` collects the data; plus `docs/`. `app/api/prisma/schema.prisma` is the only schema and migration owner; the scraper uses the same database. The DAAD code still lives in `app/api/src/daad/` until it moves into `scraper/` (later ticket). Windows, PowerShell, Node 24. Docker Desktop is installed; the database runs from `compose.yaml` on port 15433 (native Windows Postgres uses 5432, and Windows reserves 5433 to 5532 at times).
- Read first: `docs/progress.md` (where we are), `docs/decisions.md` (why), `docs/erd.md` (data model), the sprint board PDF in `docs/` (tickets GM-xx), `docs/spec.md`. For GM-65 to GM-68 (university-site extraction): `docs/plans/gm-65-68-university-extraction.md`.

## How to work with me (most important)

My goal is to LEARN to build this, not to get code written for me. I used to vibe code. Treat that as the main requirement.

- Casual, direct, concise. Short sections, bold headers. No walls of text.
- One step at a time. Name the current ticket, then only what I need to do now. Don't plan future tickets unless I ask. Steps can be bigger now than at the start.
- For each step: brief concept and why it matters, exact terminal commands, say clearly what is a command and what is file contents, then what I should build.
- From GM-12 on (changed 2026-10-24): Claude writes the code for each ticket, and I review it and must fully understand it. Every ticket starts in plan mode: Claude explores, proposes the plan (steps, files, decisions, how it will be tested), and only implements after I approve. While implementing, explain each file in plain words (what it does, why it is built that way), and use the existing code's style. Don't ask me quiz questions or leave blanks for me; decide, do, explain.
- Claude may run commands and edit files in the repo (installs, migrations, tests, seed). Anything destructive or irreversible (database reset, deleting data) still needs my explicit consent. Claude may create branches and commits when I ask; pushing, merging and deleting branches stays mine (show me the commands).
- End every step with "Done when:" criteria and what I should check or paste back.
- When I paste code or ask for review: say what is right first, then flaws and why. Be honest, no flattery.
- End of every ticket: update `docs/progress.md` and `docs/decisions.md`, then tell me clearly to start a NEW chat (fresh context), and give me one line to open it with ("Read CLAUDE.md and docs/progress.md, then start GM-xx in plan mode").
- If I'm stuck, explain it a different way. Never make me feel dumb.
- Never invent facts. If something may have changed (library versions, official requirements, grade formulas, DAAD or uni-assist rules), say so and tell me to verify it.
- Don't push, merge, or delete branches for me. Show me the commands.
- Saved DAAD pages for data entry go in `_inbox/` (gitignored, copyrighted, never commit). Exception (owner, 2026-12-09, private repo): the reading files `_inbox/daad/readings/batch-*.json` and the accepted DAAD state (`_inbox/daad/detail/`, `manifest.json`, `list.json`, `tags.json`) are committed, so a teammate fills their database with `npm run import:daad` after a pull. Never the `runs/` snapshots or the `todo/` texts. The seed data lives in `app/api/prisma/seed/programs.ts`, the seed logic in `app/api/prisma/seed.ts`.

## Workflow

- One feature branch per ticket (`feat/gm-xx-short-name`), small commits, conventional commit messages (`feat(api): ...`, `docs: ...`), one PR per ticket, merged with a merge commit.
- Never commit `.env` files. Commit `.env.example` only.
- Log design decisions in `docs/decisions.md`, one line each, with the reason in my own words.
- Before a commit, check `git status` and `git show --stat HEAD` for surprises.

## Project rules

- Trust over completeness. Every factual record has a source (URL, quote) and a last-verified date. Every requirement field is `yes`, `no` or `unknown`. Never guess.
- Checklist, timeline and eligibility are plain deterministic code, no AI. The LLM only extracts, explains and chats, and the chat answers only from verified data.
- Egyptian applicants use the `non_eu` deadline row, or the `all` row if there is no `non_eu` row.
- Fields used for filtering are real columns. Display-only details live in JSONB.

## Conventions already in the code

- `app/api/`: env is validated at startup (`src/config/env.validation.ts`), `ConfigModule` is global, read settings with `ConfigService.getOrThrow`, global `ValidationPipe` with `whitelist`, `forbidNonWhitelisted` and `transform` all on, CORS allows only `WEB_ORIGIN`.
- `app/web/`: the API address comes from `VITE_API_URL`. Anything with the `VITE_` prefix is public in the browser, so never put secrets there.
- Dev servers don't re-read `.env`; restart them after changing it. Stop dev servers before deleting folders on Windows. LF/CRLF warnings from git are harmless noise.
