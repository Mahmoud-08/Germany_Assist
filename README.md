# Germany_Assist

A guide for Egyptian students who want to do a Master's degree in Germany.
It helps them find programs that fit their profile, see exactly which
documents and stamps they need and how to get them in Egypt, and follow the
application process step by step.

## Why this exists

Information about studying in Germany is scattered across DAAD, university
websites, Facebook groups, and YouTube, and a missed stamp or deadline can
cost a whole year. This project puts the practical, Egypt-specific path in
one place, with every fact linked to its source and a last-verified date.
It is also my way of learning how to design and build a real system properly.

## Status

Early stage. The API (`app/api/`) and web app (`app/web/`) run locally. `scraper/` runs the background jobs: it fetches program pages and PDFs, extracts facts, and starts the DAAD sync on schedule.

Run the scraper (Docker database up, `scraper/.env` copied from `.env.example`): `cd scraper && npm install && npm run dev`.

## Tech stack

- Backend: NestJS (TypeScript)
- Frontend: React with Vite
- Database: PostgreSQL with pgvector
- ORM: Prisma
- AI: Claude API (data extraction and a chat helper that answers only from
  verified data)

## Project structure

- `app/`: the product students use
  - `app/api/`: the backend REST API (NestJS). Owns the database schema and migrations (Prisma).
  - `app/web/`: the frontend app (React)
- `scraper/`: background jobs that fetch and extract program data into the same database
  (the DAAD sync code still lives in `app/api/src/daad/` for now)
- `docs/`: spec, decisions log, and planning documents
- `compose.yaml`, `scripts/`: the local database, shared by both halves

## Getting started

Coming soon.

## Roadmap

- Sprint 0: setup and design
- Sprint 1: data model and first vertical slice (programs list and detail)
- Sprint 2: Egypt content and checklist engine
- Sprint 3: intake form, grade converter, program matching
- Sprint 4: data ingestion pipeline
- Sprint 5: admin review tool and verified program data
- Sprint 6: accounts, progress tracking, timeline
- Sprint 7: chat helper
- Sprint 8: feedback, Arabic support, hardening, launch