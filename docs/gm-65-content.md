# GM-65: Finish the steps and documents content

Status: built 2026-12-14 on `feat/gm-65-steps-content`. **Still open (owner):** fill in `docs/gm-65-first-hand.md`, read the new English and Arabic, commit and merge. The gap tables below describe the state **before** the ticket.

## Goal
A student reads the checklist and knows, for every step and document, **where to go, what it costs, how long it takes and how to get it**, or sees plainly that we do not know.

## Rule: every gap ends in one of three ways
1. **Official:** filled from an official page, with URL, quote and date checked.
2. **First-hand:** filled from someone who did it, labelled as such, not "verified".
3. **Not known:** the screen says so, and who to ask when we can. We stop chasing it.

Never a guessed address, fee or number of days.

## What is missing today (from `app/api/content/`, 2026-12-14)

### Locations
| Place | Used by | Today |
|---|---|---|
| Your university's offices (stamps) | s1, s2 | "Your university" or the office name only |
| Supreme Council of Universities | s2b | name only, no address |
| General Exams Administration | s3 | has an address (first-hand) |
| Foreign Ministry legalization offices | s4 | one office (first-hand); "several in Cairo, some outside" not listed |
| Recognised translators | s5 | link to the embassy's list only |
| TLScontact legalization centre | s6, s7 | "El-Sheikh Zayed", no street address |
| TLScontact visa centre | v1 | name only, no address |
| German Embassy Cairo | s7 | name only (files go in at TLScontact; say so) |
| Language test centres (IELTS, TOEFL, Goethe) | l1 | booking links only, no centres |
| Who certifies copies | u3 | unknown |

### Costs and times
- **No cost:** s1, s2, s2b, s3, s4, s5, s6, h1, l1, u3.
- **No time:** s2, s2b, s5 (only "less than a week" in a tip), s6, s7, b1, h1, l1, u3.

### How to get things
- **Documents have no "where to get it" field.** Transcript, graduation certificate, MOI letter, course descriptions and grading system never say which office issues them or how to ask.
- s2 and s2b have no tips on what to bring or how it goes.
- h1 and b1 name no providers. Decide in the plan whether to name any.

### Weak or unconfirmed
- First-hand only: s1, s2, s2b, s3, u3, course descriptions, grading system, the no-stamp documents.
- Three language links never opened (British Council, ETS, Goethe).
- Other tests (TestDaF, telc, DSH, Duolingo) and levels (B2, C1) not covered.
- Ministry of Higher Education equivalence certificate for private graduates: only a tip in s2b, may need to be its own step.
- Whether the visa needs the high-school certificate.
- s3 sits in the phase "Documents from your university" (proposal: "Your Egyptian papers").
- Arabic text is a Claude draft the owner has not reviewed.

## How we finish it
1. **Official research (Claude):** addresses first, then fees and times. Sites that block automated access are listed for the owner to open.
2. **First-hand sheet (owner):** Claude writes one fill-in list of the questions no official page answers. The owner answers from experience and asks friends who did it. Blank answers become "not known".
3. **Build:**
   - `places` on a step: name, Arabic name, Google Maps link, source, date checked (owner, 2026-12-14: no typed addresses).
   - `where_to_get` on a document: office and short instructions (English and Arabic).
   - Both go in the existing `details` JSONB, so **no migration**.
   - Content validation, API and checklist screen show them, each place as a link to its map listing.
4. **Review (owner):** read the new English and Arabic.
5. **Test:** content validation tests, `npm run import:content` twice with no duplicates, web tests, browser check of the checklist plus a manual test list.

**Proposed limit:** university offices are described once in general terms, not collected for each of the listed universities.

## Done when
- Every step that means going somewhere has a place with a Google Maps link and a source, or says "not known".
- Every document says where to get it, or "not known".
- Every missing cost and time above is filled or deliberately left "not known".
- Every language link was opened once.
- The owner has read the Arabic.
- Tests pass and the checklist was checked in a browser.

## Not in scope
Anything about program websites or extraction (GM-31 to 34), and steps after booking the flight (GM-46).
