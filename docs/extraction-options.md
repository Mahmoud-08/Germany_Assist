# GM-31: ways to run the extraction (options to choose from later)

Written 2026-11-11 for the owner. Nothing here is decided. Money numbers are **my estimates**, not
measurements: the real cost per program comes from the pilot (`npm run extract:report`).
Prices come from the Claude API price list I had (cached 2026-10-06): **check anthropic.com before
trusting any total.**

## The problem

The code for GM-31 is built and tested (a fake Claude, no real calls yet). Reading all programs with
Opus 5.5 would cost roughly **$200** (about 678 programs, about 30 million input tokens, dry run on
2026-11-10). That is too much. Almost all of the cost is the pages we send, not the answers.

## The ways to run it

Pick one, or mix them (they combine).

### A. Read by hand in Claude Code (no API key, $0 in API money)
- **How:** a small command writes out what would be sent for one program. I read it here (or give it
  to helper agents), write the answer as a JSON file, and a new `extract:import` command runs the
  same schema check and the same exact-quote check, then stores it in the same tables.
- **Safe?** Yes: the quote check is code, so an invented or invalid answer is never stored.
- **Cost:** your Claude Code usage. I do not know your plan's limits, so a big run may hit them.
- **Weak points:** slow (hours, you watch it), cannot run on a schedule, so the yearly re-run and
  change detection (GM-33) would be by hand again. No token or dollar log per run.
- **Good for:** the 20-program pilot, a few dozen programs per session, the big universities first.

### B. API with Haiku 5.5 (cheapest API model)
- **Cost:** about **$5** for all programs (input about $0.10 per million tokens, output about $0.50).
- **Catch:** Haiku charges more for prompts over 100K tokens, and some inputs are bigger, so the page
  cap must be lowered for it (a one-line change).
- **Unknown:** how well it reads German regulations. GM-32 (accuracy report) answers that.
- **Needs:** an API key and billing (prepaid credits may be possible: check the Console).

### C. API with Sonnet 5.5
- **Cost:** about **$100** for all programs, about half of that with D.
- **Good for:** only the programs where Haiku was unsure or wrong (see F).

### D. Batch API (any API model)
- **Cost:** 50% off. Results arrive within hours, not instantly. **Not built yet** (small change).

### E. Send fewer pages (any model)
- **How:** skip pages that never hold admission rules (course catalogues, "student experience",
  structure pages, old versions of a regulation) before sending.
- **Effect:** I guess a third to a half less input. Not measured. A small change after the pilot.

### F. Two steps: cheap first, expensive only where needed
- Haiku (B) reads everything. Only programs where it failed or was unsure go to Sonnet (C) or Opus.
- You pay more only where the cheap model is wrong.

### G. Run fewer programs
- Only the 20 biggest universities (287 programs, 41%), or only programs a student shortlists.
- Combines with everything above.

### H. Opus 5.5 on everything (the original plan)
- About **$200** (about $100 with D). Probably the most accurate, but not needed until the accuracy
  report shows cheaper models are not good enough.

## Rough total for all programs (estimates)

| Plan | Total | Needs API key | Repeatable each year |
|---|---|---|---|
| A by hand | $0 | no | no (by hand again) |
| B Haiku | about $5 (about $2.5 with D) | yes | yes |
| C Sonnet | about $100 (about $50 with D) | yes | yes |
| F Haiku, then Sonnet on the failures | about $10 to $30 | yes | yes |
| H Opus | about $200 (about $100 with D) | yes | yes |

## What I recommend (you decide)

1. Do the **20-program pilot by hand (A)**: no key, no money, tests the prompt and the checks on real
   pages, and OTH can be compared with the hand-researched seed rows.
2. Then decide from real numbers. If Haiku (B) is good enough, it is cheap and repeatable.
3. Add E and D after the pilot, run G first if money stays tight.

## Questions only you can answer

- How much are you willing to spend on API credits in total? (The choice follows from this.)
- Is a yearly by-hand re-run acceptable, or must it run by itself?
- Which universities matter most to your students? (For G.)
- What are your Claude Code plan's usage limits? (For A at scale.)

## Where the code is

`scraper/src/extract/` (schema, quote check, page selection, prompt, Claude wrapper, run logic),
`scraper/src/jobs/extract-program.ts`, `scraper/src/cli/extract-enqueue.ts` and `extract-report.ts`.
The model is a setting: `EXTRACT_MODEL` in `scraper/.env` (default `claude-opus-5-5`).

## What the by-hand pilot showed (2026-11-11)

Five programs (OTH, Magdeburg, Ulm, Dortmund, Kiel) were read blind by Sonnet 5.5 helper agents and
stored through `extract:import`: **108 facts, 0 dropped, about 541k tokens, 1 to 3 minutes of agent
time per program** (75k to 180k tokens each). Against OTH's hand-researched seed rows it agreed on
everything that was in the pages.

What this means for the plans above:

- **A (by hand) works, but not for everything.** At about 100k tokens per program, 678 programs would be
  roughly 65 million tokens of Claude Code usage, far more than a Pro plan allows. Fine for a few
  dozen programs (the big universities first), not for all.
- **Sonnet-level reading is good enough on the pages we have.** That is a first sign that the cheaper
  API plans (B Haiku, C Sonnet) may be good enough. **Not proven:** one program has an answer key.
- **A cheap test now makes sense:** run the same five programs through the API with Haiku 5.5 (a few
  cents), and compare its facts with the five stored by-hand answers (a baseline, not the truth).
  That is a small version of GM-32 and answers the Haiku question before any real spend.
- **The pages are the bigger limit than the model:** all five programs cite documents we do not have
  (19, 8, 9, 7 and 10 of them). Money spent on a better model does not fix that; fetching those
  documents (GM-30c) does.
- **Five fixes are known for the next prompt version** (listed in `docs/decisions.md`, GM-31): applicant
  scope, "strictly better than", one fact per test, older lists, missing documents.
