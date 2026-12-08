<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## API

Needs the local database running (`docker compose up -d` from the repo root) and seeded (`npm run seed`), and `app/api/.env` copied from `.env.example`. After any schema change run `npx prisma generate`.

| Endpoint | What it does |
|---|---|
| `GET /health` | `{ "status": "ok" }` |
| `GET /programs` | Paged list of programs. Optional filters: `category` (`Computer Science` or `Engineering`), `specialty` (repeatable, values from `/programs/filters`), `type` (institution type, repeatable: `university`, `applied_sciences`, ...), `q` (search in program and university name), `language` (`english_only`, `german_only` or `both`, where both means German and English), `intake` (`winter` or `summer`, repeatable: `?intake=winter&intake=summer` means either), `page` (default 1), `limit` (default 20, max 100). Different filters combine with AND, several values of one filter with OR. Answer: `{ data, meta: { page, limit, total, totalPages } }`. |
| `GET /programs/filters` | Options for the filter controls with counts over all programs: `{ categories: [{ value, count, specialties: [{ value, count }] }], types: [{ value, count }] }`. |
| `GET /programs/:id` | One program with university, fees, requirements and deadlines. Every fact carries its source (`url`, `quote`, `fetchedAt`). |

| `POST /checklist` | Body `{ "profile": { "universityKind": "public" \| "private" }, "programIds": ["<uuid>", ...] }`. `profile` and `universityKind` are optional (left out = unknown, the stamp steps come back `conditional`); `programIds` is required (can be empty, max 20, no duplicates). Answer `200`: `{ programs, steps, documents, notes }`. `programs` shows what we derived per program (`route`, `requiresLanguageTest`). A program id that does not exist gives `404`. Steps and documents come from `app/api/content/*.yaml`, read once at startup (restart after editing). |

| `POST /matching` | Body: the profile (same rules as `POST /profile/validate`). Query (all optional): `status` (`eligible`, `partially_eligible` or `not_eligible`), `page` (default 1, needs a `status`), `limit` (default 20, max 50). Answer: `{ groups, totals, page, limit, hiddenByPreferences }`. Every program is matched on every request; only the answer is cut into pages. Without `status` each group returns its first page; with it only that group, at that page. `totals` is the full size of each group. Each item carries its reasons, each with its source. |

Errors: a bad filter, a bad paging value or an unknown query parameter gives `400` with a message that says what is wrong. A malformed `:id` gives `400`, an unknown one gives `404`.

The API returns every row exactly as stored. Picking the Egyptian applicant's row (`non_eu`, else `all`) is not its job.

Amounts are strings (for example `"391.8"`), dates are ISO strings.

```bash
# unit tests (no database needed)
npm run test

# end-to-end tests: they run on their own database, `<your database>_test`, seeded with the
# 5 hand-entered programs. Create it once (and after a schema change) with:
npm run test:db:setup
npm run test:e2e
```

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

## Content (Egypt steps and documents)

The steps and documents of the Egypt process live in `app/api/content/steps.yaml` and `app/api/content/documents.yaml`, each with a source. After editing, run `npm run import:content` (database must be running and migrated). The import checks the files first and changes nothing if they are wrong. It matches entries by `key`, updates changed ones, and deletes entries that are no longer in the files. `npm run seed` and `npm run db:reset` run it too.

## DAAD import (programs from the saved DAAD pages)

Three steps, all local. The raw pages stay in `_inbox/daad/` (gitignored, copyrighted, never commit).

```bash
npm run pull:daad                 # save the list and every detail page (GM-28, skips pages already saved)
npm run pull:daad -- --tags       # which area, CS subject and institution type each program is in (about 90 s)
npm run import:daad -- --dry-run  # read and check every page, write nothing; look at _inbox/daad/import-report.json
npm run import:daad               # load the programs into the database
```

The import is plain code (`src/daad/daad.parser.ts`, no AI). It can be run again: a program keeps its id and only its own fees, requirements and deadlines are replaced. Programs entered by hand (their source has `contentHash = 'manual-entry'`) are skipped. `npm run seed` wipes everything, so run `npm run import:daad` again after it.

What it reads: language levels, tuition and semester fees, deadlines and the application route, and the degree text (kept as text). It does not read grade limits, GRE or degree fields: when the page mentions a GRE or a grade it adds an `unknown` row flagged `mentionedOnPage` with the sentence as the quote. Every quote is at most about 300 characters and the parser checks that it is on the page; a quote that is not is dropped and reported. Every imported program is `unverified`.
