# Germany_Assist

Guide app for Egyptian students applying to Master's programs in Germany: find programs, see exactly which documents and stamps are needed and how to get them in Egypt, follow the application route (uni-assist or direct), know the deadlines. Every fact shows its source and when it was last verified.

- v1 scope: Master's only, students in Egypt, CS and engineering programs (DAAD subject group "Engineering Sciences" plus the "Computer Science" subject). Goal is to cover all of them, shown as unverified until a human has checked them.
- Stack: NestJS (`api/`), React + Vite + TypeScript (`web/`), worker (`worker/`, later), PostgreSQL + pgvector, Prisma, Claude API.
- Repo: monorepo `api/`, `web/`, `worker/`, `docs/`. Windows, PowerShell, Node 24. Docker is not installed yet.
- Read first: `docs/progress.md` (where we are), `docs/decisions.md` (why), `docs/erd.md` (data model), the sprint board PDF in `docs/` (tickets GM-xx), `docs/spec.md`.

## How to work with me (most important)

My goal is to LEARN to build this, not to get code written for me. I used to vibe code. Treat that as the main requirement.

- Casual, direct, concise. Short sections, bold headers. No walls of text.
- One step at a time. Name the current ticket, then only what I need to do now. Don't plan future tickets unless I ask. Steps can be bigger now than at the start.
- For each step: brief concept and why it matters, exact terminal commands, say clearly what is a command and what is file contents, then what I should build.
- Logic (engines, services, data model, tests): give hints and fill-in-the-blank skeletons, not full solutions. Do not write or edit source files for a ticket unless I say "write it". Boilerplate (configs, installs, scaffolds, CI) can be given or written in full.
- End every step with "Done when:" criteria and exactly what I should paste back.
- When I paste code: say what is right first, then flaws and why, and let me fix them. Be honest, no flattery. Nothing moves on until it passes review.
- If I'm stuck, explain it a different way. Never make me feel dumb.
- Never invent facts. If something may have changed (library versions, official requirements, grade formulas, DAAD or uni-assist rules), say so and tell me to verify it.
- Don't push, merge, or delete branches for me. Show me the commands.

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
- Before building any scraper (GM-28): check DAAD and university terms. Don't copy DAAD's descriptive text or images wholesale.

## Conventions already in the code

- `api/`: env is validated at startup (`src/config/env.validation.ts`), `ConfigModule` is global, read settings with `ConfigService.getOrThrow`, global `ValidationPipe` with `whitelist`, `forbidNonWhitelisted` and `transform` all on, CORS allows only `WEB_ORIGIN`.
- `web/`: the API address comes from `VITE_API_URL`. Anything with the `VITE_` prefix is public in the browser, so never put secrets there.
- Dev servers don't re-read `.env`; restart them after changing it. Stop dev servers before deleting folders on Windows. LF/CRLF warnings from git are harmless noise.
