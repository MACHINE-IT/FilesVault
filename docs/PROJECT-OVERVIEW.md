# FilesVault: Project Overview

Start here if you are new to the project. This file explains what we are building, why we made the main decisions, and where everything else lives.
Last updated: 2026-12-23. For the status of every feature, see [FEATURE-CHECKLIST.md](FEATURE-CHECKLIST.md).

## 1. What it is

FilesVault is a secure vault for personal and family documents, inspired by DigiLocker. Users store documents (medical, vehicle, property, education, finance, insurance, personal, custom) in folders. Each folder category has its own metadata (for example vehicle number or policy number), and documents can carry expiry dates with reminders.

It is a side project and a portfolio piece. Constraints:

- Free-tier services only.
- 6 to 8 week time-box.
- Phase 1: single user, web-first.
- Phase 2: family sharing. The data model is already ready for it: every record carries `ownerId` and `familyId` (null in Phase 1).

### Phase 1 features

This is the agreed scope. Section 5 says which parts exist today.

- **Auth:** email and password, plus Google sign-up and login, email verification, forgot password, account creation with profile fields.
- **Dashboard:** total documents, storage used, expiring within 30 days, recent uploads, category breakdown, recent activity.
- **Folders:** nested folders with predefined categories (Medical, Vehicle, Property, Education, Finance, Insurance, Personal).
- **Documents:** upload, preview (PDF and images), download, replace (the old version is kept), delete, with folder-specific details.
- **Organising:** global search, tags, notes.
- **Expiry:** expiry date with a reminder X days before, by email and in the app.
- **Trash:** soft delete, kept for 30 days.
- **Storage:** usage meter.
- **Activity log (append-only):** login, failed login, upload, view, download, replace, delete, password change.
- **Settings:** profile, password change, logged-in devices, account delete, data export.
- **Look:** dark and light theme.
- **Optional if time allows:** 2FA (TOTP).

### Out of scope for Phase 1

Family sharing, eSign, OCR or AI, WebSockets or online status, Aadhaar, DigiLocker integration, emergency access, mobile app.

- **Never store or extract Aadhaar or PAN numbers.** There are no such fields in any schema. Do not add them.
- ClamAV malware scanning waits for Phase 2. Until then uploads are marked "unscanned".

### Later: mobile

The API stays client-agnostic (cookie and token auth, versioned, documented with OpenAPI) so a React Native app can reuse it. A responsive PWA is the fallback.

## 2. Stack

| Layer | Choice |
|---|---|
| Monorepo | pnpm + Turborepo: `apps/web`, `apps/api`, `packages/shared` |
| Web | Next.js 16 (App Router), TypeScript strict, Tailwind 4. shadcn-style components on Radix, next-themes, React Hook Form + Zod, TanStack Query |
| API | NestJS 12 (Express, ESM, TypeScript 6), REST under `/api/v1`, Swagger (non-production only) |
| Validation | Zod, shared between web and api via `packages/shared`. Nest 12 Standard Schema pipe |
| Database | MongoDB Atlas M0 + Mongoose |
| File storage | Cloudflare R2 (S3 API) behind a `StorageProvider` interface |
| Auth | Better Auth: email + password and Google OAuth (planned, not built yet) |
| Email / jobs | Resend, node-cron (planned) |
| Hosting | Vercel (web), Render (api) (planned) |
| Tests | Vitest |

## 3. Repository map

```
apps/web         Next.js app
apps/api         NestJS API (src/common, src/config, src/health today; feature modules to come)
packages/shared  Zod schemas and constants used by both apps
docs/            Guidelines. Read the relevant one before coding
AGENTS.md        Rules and commands for AI coding agents
.github/         Copilot agents and path-scoped instructions
README.md        Run and check instructions
```

Guideline docs:

- `docs/backend-architecture.md`: module layout, request pipeline, validation, DTOs
- `docs/database-guidelines.md`: schemas, indexes, soft delete, ownership
- `docs/frontend-design-guidelines.md`: shadcn/ui, tokens, layout, accessibility
- `docs/ai-workflow.md`: how we use Copilot and Claude

## 4. Architecture and key decisions

Each decision includes the reason, so you can tell when it no longer holds.

**Storage is provider-agnostic.** A thin `StorageProvider` interface with one S3-compatible implementation. R2 is the provider now. Moving to AWS S3 later means changing config and credentials, not call sites. Uploads and downloads use presigned URLs.

**R2 has no hard spend cap, so limits are enforced in the app.** Max file size 20 MB, per-user quota 100 MB (both constants in `packages/shared`). Allowed types: PDF, JPG, PNG, DOCX. Magic-byte detection is a best-effort hint only; do not treat it as proof a file is safe.

**Auth: Better Auth, chosen over Supabase.** It keeps users and sessions in our own MongoDB and gives us full control of the security model. Its NestJS integration is community-maintained, so pin versions and read the changelog before upgrading. The design:

- Deny by default: a global guard protects every route. A route is open only if it has `@Public()`.
- Sessions are stored in the database and revocable, in httpOnly cookies (not JWTs in browser storage). The original brief suggested short-lived access tokens with refresh rotation; revocable sessions replaced that for the web app.
- Passwords use Argon2id. Repeated failed logins lock the account temporarily.
- Sensitive actions (delete, password change, and similar) require a recently authenticated session.
- CSRF protection: SameSite=Lax cookies plus an Origin check.
- Same origin: the browser only talks to the Next.js origin, and Next rewrites `/api/*` to the API. That keeps cookies first-party and CORS tight.

**Every request is checked, not just at login.** The pipeline is Helmet, strict CORS, rate limiting (`@nestjs/throttler`), the auth guard, strict Zod validation, an ownership-scoped query, an audit log entry, and a global exception filter that never leaks internals.

**Upload validation (server side, authoritative):** size limit, MIME type plus magic-byte check, filename sanitisation, random storage keys, SHA-256 checksum.

**Privacy and backups.** Private bucket with no public URLs, HTTPS with HSTS, encryption at rest, data export and account delete (DPDP Act awareness), database and storage backups.

**Data access rules (non-negotiable):**

- Every query is scoped by owner: `{ _id, ownerId: user.id }`. A foreign or missing resource returns 404, never 403.
- Validate IDs as ObjectIds and build filters explicitly. Never pass `req.body` or `req.query` into a Mongoose filter. Mongoose `sanitizeFilter` alone is not enough (CVE-2026-42334).
- Responses are DTOs. Never return a raw Mongoose document.
- Soft delete with a 30-day trash before purge. Replacing a file keeps the old version in `documentVersions`.
- Folder-category metadata is config in `packages/shared`, validated with strict Zod schemas (unknown fields rejected).
- Audit log entries for: login, failed login, upload, view, download, replace, delete, password change.

**Security references.** We follow the OWASP Cheat Sheet Series (https://cheatsheetseries.owasp.org/) and map sheets to features as we build. `AGENTS.md` is treated as security-critical config: changes need review.

**Supply chain.** pnpm with a 3-day `minimumReleaseAge`, exact version pinning (`save-exact`), install scripts blocked by default, `pnpm audit` in checks. Planned: gitleaks pre-commit, CI with actions pinned to commit SHAs, Dependabot, Semgrep or CodeQL, and Knip or Fallow for dead code.

**NestJS 12 is not the NestJS most docs describe.** Packages are ESM-only, so relative imports end in `.js`. Validation uses Standard Schema (`StandardSchemaValidationPipe`, `@Body({ schema })`). Tests run on Vitest. Check `https://docs.nestjs.com/llms.txt` before using an API from memory.

## 5. Current status (2026-12-23)

The full list, item by item, is in [FEATURE-CHECKLIST.md](FEATURE-CHECKLIST.md).

### Done

- Monorepo foundation: `apps/web`, `apps/api`, `packages/shared`.
- API skeleton: Helmet, CORS, rate limit baseline, error filter, env validation, health endpoint at `/api/v1/health`, Mongo connection.
- Shared package: ids, categories and metadata schemas, folder and document rules (tags, notes, names, reminders), limits, error shape.
- Folder tree backend: schema, indexes, owner-scoped service and routes (`/api/v1/folders`), tested on a real MongoDB. The web pages do not call these routes yet (see the next section).
- **Accounts, for real** (Better Auth, Argon2id): sign-up with name, email and password, email confirmation, sign-in, sign-out, forgot and reset password, 2FA with an authenticator app and recovery codes, lockout after 5 wrong passwords, signed-in devices list, change password, export, delete account, 7 starter folders for each new account. The API refuses every request without a session unless a route is marked `@Public()`, checks the browser origin on every change, and enforces password re-entry for sensitive actions on the server. Emails are printed in the API terminal until Resend is added at the end of the project.
- Web UI: every Phase 1 screen. The sign-in screens and Settings use the real API. The vault pages run on **sample data**: Dashboard, folders (cards on the Folders page, one tree of subfolders and documents inside each; create in place, rename, move, delete, restore), documents (upload, preview, download, edit, move, replace with versions, tags, notes, sort and filter), trash, search, reminders, activity log, settings (profile, password, devices, export, delete account), error pages, light and dark themes, phone layout.

### How the sample data works

The vault pages (dashboard, folders, documents, trash, activity, reminders) still read `apps/web/features/vault/mock-db.ts`, which holds everything in memory. `features/vault/api.ts` is the only file that reads it, apart from tests. **A page reload resets it.** Folders hold documents and documents need file storage, so the vault is connected in one step when documents and R2 are built: replace the functions in `features/vault/api.ts` with calls to `/api/v1`.

Accounts are already real: `features/account/api.ts` and `features/auth/api.ts` call the API and Better Auth. The password prompt for sensitive actions is checked by the server (`POST /api/v1/me/verify-password`).

### Behaviour the backend must keep

- Folders nest 10 levels. The Folders page shows cards; inside a folder, everything shows as a thread, oldest first. A subfolder takes its parent's category. How they are stored: "The folder tree" in `docs/database-guidelines.md`.
- Deleting a folder moves it, its subfolders and its documents to trash as one unit. Restoring brings back the same structure, empty subfolders included. Anything deleted earlier stays in trash.
- Restoring one document out of a deleted folder brings back only the folders it needs.
- Moving a folder takes everything in it along. Under a parent of another category, the whole branch takes that category, after a warning about details that would be lost.
- Moving a document to another category drops the detail fields that do not apply, after a warning.
- Earlier versions count toward the storage quota and are removed with the document.
- Changing the password signs out other devices.

### Not built yet

- Web vault connected to the API (folders, documents, trash, activity), planned together with documents.
- Backend: the other database schemas and feature modules, R2 storage, reminder jobs, Resend for real email, audit log (login and failed-login records).
- Google sign-in is built but untested: it needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- Operations: CI, secret and code scanning, deployment.

## 6. Suggested build order

1. ~~Better Auth with the global guard and `@Public()`, plus the auth screens.~~ Done.
2. The remaining database schemas and indexes per `docs/database-guidelines.md`.
3. Folder and document APIs, then the storage provider and presigned upload and download with size and quota limits.
4. Connect the web app: folders, documents, versions, trash.
5. Audit log, expiry reminders, settings APIs.
6. CI and security tooling, then deploy.

### Open decisions

- None right now. Decided: 2FA is in Phase 1; sign-up collects name, email and password (12 or more characters); Resend email is added at the end of the project.

## 7. How we work

- Copilot in VS Code does the implementation. Claude is used for planning and review. Custom agents live in `.github/agents/` (planner, backend, frontend, database, auth-storage, security-reviewer, test-engineer).
- Before saying a task is done: `pnpm lint && pnpm typecheck && pnpm test` must pass. A passing suite is not proof of security, so read the diff.
- Adding a dependency, or changing auth, CORS, CSP, rate limits, CI or the agent files, needs a deliberate decision. See the "Ask first" list in `AGENTS.md`.

## 8. Running it

See `README.md`. Short version: install pnpm, `pnpm install --frozen-lockfile`, copy the two `.env.example` files, set `MONGODB_URI`, then `pnpm dev`. Web is on http://localhost:3000 and the API on http://localhost:4000.
