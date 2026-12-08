# Stitch design (GM-64)

The owner's screens from Google Stitch, exported as HTML on 2026-12-08. They are the visual
reference for `app/web`: colors, type, spacing, the U-Bahn line motif, the "ticket" cards.

**The text in them is placeholder, not data.** Program names, deadlines, fees, the blocked-account
amount, "Verified 2026-11-28" and the Cairo office names were made up by the design tool. The app
shows only what the API returns, with its source. Never copy a fact from these files.

| File | Screen | Used for |
|---|---|---|
| `1-landing-dark.html`, `1b-landing-light.html` | Landing | `LandingPage` (both themes) |
| `2-program-search.html` | Program search | `ProgramListPage`, `ProgramCard`, filters |
| `3-program-detail.html` | Program detail | `ProgramDetailPage` |
| `4-document-checklist.html` | Document checklist | `ChecklistPage` (no status tracking until GM-43) |
| `5-application-timeline.html` | Timeline | not built yet (needs the timeline engine, GM-44/45) |

Open a file in a browser to see it. It loads Tailwind and fonts from the internet.
