# Security checklist (GM-57)

Written 2026-12-14, on `feat/gm-57-account-security`. One line per item: what it is, status, where it is tested. "Known limit" lines are things we chose not to do yet, on purpose, with the reason. If something here stops being true, change this file in the same commit.

Status: **done** = built and tested, **limit** = works, with a stated limit, **later** = not built, owned by another ticket.

## Passwords and recovery
| Item | Status | Where / how it is checked |
|---|---|---|
| Passwords stored as argon2id (19 MiB, 2 passes, 1 lane), one PHC string, per-password salt | done | `password.spec.ts`; `auth.e2e-spec.ts` (hash starts `$argon2id$`) |
| Constant-time comparison of the hash | done | `password.ts` (`timingSafeEqual`) |
| Login for an unknown name or a Google-only account still spends one hash (no username listing by stopwatch) | done | `password.spec.ts` (dummy takes real time); `security.e2e-spec.ts` timing test; mutation check: removing the dummy hash fails it |
| Same message for unknown user, wrong password, Google-only account | done | `auth.e2e-spec.ts` |
| Password rule: 8 to 128 characters, nothing else (long beats clever) | done | `register.body.ts`; `auth.e2e-spec.ts` |
| Recovery code at sign-up (80 random bits, shown once, only its SHA-256 kept) | done | `recovery-code.spec.ts`; `security.e2e-spec.ts` |
| Reset password with the code: generic 401 for unknown user / Google-only / wrong code, the used code dies and a new one is issued, all sessions end, the same code sent twice at once works once | done | `security.e2e-spec.ts` |
| New recovery code needs the current password | done | `security.e2e-spec.ts` |
| Change password: needs the current one, ends the other devices, keeps this one | done | `security.e2e-spec.ts`; real Chrome (second device logged out) |
| Registering still says "This username is taken" | **limit** | Usernames are meant to be visible. Someone can test whether a name exists through `/auth/register`; the rate limit slows it (5 per IP per hour). Not fixable without an email step. |
| Recovery code lost and password forgotten = account is lost | **limit** | The price of "no email". Said on the sign-up page, the recovery page and the privacy page. |

## Sessions and tokens
| Item | Status | Where / how it is checked |
|---|---|---|
| Access token: HS256 JWT, 15 minutes, audience `access`, memory only (never localStorage) | done | `auth.guard.ts`; `auth.e2e-spec.ts`; `auth.test.ts` |
| Refresh token: 32 random bytes, httpOnly + SameSite=Strict + Path=/auth cookie, `Secure` in production, only its SHA-256 in the database | done | `auth.e2e-spec.ts` (cookie flags); real Chrome |
| Refresh-token rotation: every refresh issues a new token | done | `security.e2e-spec.ts`; real Chrome (cookie value changes on reload) |
| Reuse detection: the replaced token after a 30 s grace window = theft = every session of that user is deleted | done | `security.e2e-spec.ts`; mutation check: removing the delete fails it |
| Two tabs refreshing at the same moment do not log the user out | done | `security.e2e-spec.ts` (concurrent double refresh, previous token inside 30 s) |
| Log out everywhere | done | `security.e2e-spec.ts`; real Chrome (other device logged out) |
| Expired sessions removed (hourly job) | done | `security.e2e-spec.ts` (`SessionCleanupService.run()`); the timer is `unref()`ed and cleared on shutdown |
| An access token stays valid up to 15 minutes after logout, password change or account deletion | **limit** | A JWT is checked without a database read, that is the point of it. The short life is the control. Said on the account page. |
| Rotation remembers only the previous token, not the whole chain | **limit** | Enough to catch a stolen token being used after the real browser moved on. A browser that loses the response of a refresh and retries after 30 s is logged out (safe direction). |
| Same-site requirement | **limit** | The refresh cookie is `SameSite=Strict`: web app and API must be on the same site (e.g. `app.example.com` and `api.example.com`). Different domains would never send it. Decide this in GM-59 (deployment). |

## Brute force and abuse
| Item | Status | Where / how it is checked |
|---|---|---|
| Login: 10 tries per username per 15 min, 20 per IP per minute; a name that does not exist is counted the same, so a 429 never says which names are real | done | `rate-limit.e2e-spec.ts`; real Chrome (11th wrong try shows the message) |
| Register: 5 per IP per hour | done | `rate-limit.e2e-spec.ts` |
| Reset password: 5 per username and 5 per IP per hour (a recovery code cannot be guessed; it is 80 bits anyway) | done | `rate-limit.e2e-spec.ts` |
| Routes that check your password (change password, new recovery code, delete account): 10 per account per hour, so a stolen 15-minute token cannot be used to guess the password | done | `rate-limit.spec.ts`; `rate-limit.e2e-spec.ts` |
| Only those routes are throttled; browsing, refresh and the data routes are not | done | `rate-limit.e2e-spec.ts` |
| Limits are in memory: they reset when the server restarts and are not shared between servers | **limit** | Fine for one server. Move to Redis or the database when there are several (note for GM-59). |
| A real user can be locked out of their own name for up to 15 minutes if someone hammers it | **limit** | The usual price of per-name limits. The per-IP limit protects the other direction. |
| Behind a proxy the limiter must see the real IP: `TRUST_PROXY` = number of proxies | done | `app.setup.ts`; `.env.example`. **Must be set correctly at deployment (GM-59):** too high lets anyone fake an IP, too low makes everyone share one. |

## Input, headers, transport
| Item | Status | Where / how it is checked |
|---|---|---|
| Every body checked by a DTO: unknown fields refused, types and lengths enforced (global `ValidationPipe`: whitelist, forbidNonWhitelisted, transform) | done | each DTO; `auth.e2e-spec.ts` |
| Usernames `^[a-z0-9_]{3,30}$`, trimmed and lowercased before checking | done | `dto/username.ts` |
| Security headers on every answer (helmet 9, defaults) | done | `security.e2e-spec.ts`; real Chrome (no CORS or CSP errors from the web app) |
| CORS: only `WEB_ORIGIN`, with credentials, never `*` | done | `app.setup.ts`; real Chrome |
| In production `WEB_ORIGIN` must start with `https://` (the cookie is `Secure`) or the server refuses to start | done | `env.validation.ts` |
| Open redirect after login: only paths on our own site | done | `lib/auth.ts` `nextPath`; `auth.test.ts` |
| Google ID token verified by `google-auth-library` (signature, audience, expiry); only Google's `sub` stored | done | `google-verifier.ts`; `auth.e2e-spec.ts` (fake verifier) |
| A Google signup ticket cannot be used as a login (audience `google-signup` vs `access`) | done | `auth.e2e-spec.ts` |

## Data, privacy, deletion
| Item | Status | Where / how it is checked |
|---|---|---|
| Delete account: removes user, profile, checklist and sessions; needs the typed username, plus the password for password accounts | done | `security.e2e-spec.ts`; real Chrome |
| Per-account data: every `/me/*` query uses the id from the token (profile, checklist, ticked steps) | done | `me.e2e-spec.ts` (user B never sees user A's profile, checklist or progress); `me.service.spec.ts` |
| Privacy page (`/privacy`, linked from the footer): what is stored, what is not, the one cookie, deletion | done | real Chrome; the page matches the code: no analytics, no external fonts, localStorage holds only the theme |
| No email, no real name, no Google email stored | done | `schema.prisma` |

## Access control
| Item | Status | Where / how it is checked |
|---|---|---|
| Roles `user`, `reviewer`, `admin` in the database; `@Roles()` + `RolesGuard` read the role per request, so removing a role works at once | done | `roles.guard.spec.ts`; `security.e2e-spec.ts` (probe route, same token before and after a role change) |
| Roles are set only with `npm run user:role -- <username> <role>` (no web way to become admin) | done | `scripts/set-role.ts` |
| No route uses `@Roles()` yet | **later** | The review queue (GM-34) and verified-by (GM-36) will. |

## Secrets and dependencies
| Item | Status | Where / how it is checked |
|---|---|---|
| `.env` files never committed; `.env.example` lists every variable | done | `.gitignore`; each commit checked with `git status` |
| `JWT_ACCESS_SECRET` at least 32 characters, validated at startup | done | `env.validation.ts` |
| `VITE_` variables hold only public values (the Google client ID is public by design) | done | `app/web/.env.example` |
| Dependency audit, web | done | `npm audit`: **0** after `react-router` 8.5.0 → 8.5.4 (patch release, same major) |
| Dependency audit, API | **limit** | `npm audit fix` (no `--force`): 49 → 38, critical 1 → 0, high 6 → 3. The 3 high left are one chain: the Prisma **command line tool** pulls `@prisma/config` → `effect`, a ReDoS in `Schema.TemplateLiteral`. It is a build-time tool, not in the running server, and npm's offered "fix" is a downgrade to Prisma 6.12. The other 35 moderate are dev tools (Jest, Nest CLI, `@swc/cli`, ESLint, `cheerio` via the scraper) with the same kind of "fix" (a downgrade). Revisit when Prisma 7 ships a patched release. |

## Not built (on purpose)
- Email: no verification, no email reset. The recovery code replaces it.
- Two-factor login.
- Linking a Google account to a password account (no email to match them by).
- A list of "your devices" with a per-device log out (log out everywhere exists).
- An admin screen (roles are set from the command line).
- HTTPS, domain, the same-site decision, `TRUST_PROXY`, shared rate-limit storage: GM-59.
- Backups and what happens to data in them: not decided yet, so not promised on the privacy page.
