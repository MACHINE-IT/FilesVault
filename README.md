# LifeVault

A secure vault for personal and family documents, inspired by DigiLocker. Keep IDs, certificates, insurance, vehicle and medical papers in one private place, organised in folders, with expiry reminders so nothing lapses.

> **Status: work in progress.** The web UI is built and runs on sample data. Login, the real database connection and file storage are the next steps. See [Roadmap](#roadmap).

This is a side project built with free-tier services only, in a 6 to 8 week time-box.

## Features

**Built (UI, on sample data)**
- Dashboard with storage use and documents expiring soon
- Folders as cards with document counts
- Nested subfolders up to 10 levels deep, shown as a thread, with a folder icon on every row to add a subfolder in place
- Rename, move and trash folders, with Undo and a Trash page that restores the full structure
- Upload with validation, tags, notes, versions and replace
- Search, sort and filters, expiry reminders, activity log, settings, light and dark mode
- Responsive from phone to desktop, keyboard friendly

**Built (backend, tested, not connected yet)**
- Folder tree service and database model, covered by end-to-end tests on a real MongoDB

**Planned**
- Login and sign-up with [Better Auth](https://www.better-auth.com/), 2FA
- Private file storage on Cloudflare R2 behind a provider-agnostic interface (S3 later)
- Family sharing (Phase 2) and malware scanning (Phase 2)

The full list is in [`docs/FEATURE-CHECKLIST.md`](docs/FEATURE-CHECKLIST.md).

## Security approach

Security is a design input, not an afterthought. Guided by the [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/).

- Private storage bucket, no public URLs, downloads only through short-lived presigned URLs
- Server-side ownership check on every request
- HTTPS and HSTS, Helmet, strict CORS, Zod validation on every input
- Upload checks: size limit, MIME plus magic-byte check, filename sanitisation, random storage keys, SHA-256 checksums
- Revocable database sessions in httpOnly cookies, rate limiting, login lockout, CSRF protection
- Per-user storage quota enforced in the app
- Aadhaar and PAN numbers are never stored or extracted
- Data export and delete, in line with the DPDP Act

Found a security problem? Please open a private security advisory on GitHub instead of a public issue.

## Tech stack

| Part | Tools |
| --- | --- |
| Web | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui and Radix, TanStack Query, React Hook Form |
| API | NestJS 12, Mongoose, MongoDB |
| Shared | TypeScript and Zod schemas used by both apps |
| Tooling | pnpm and Turborepo monorepo, Vitest, ESLint |

## Project layout

```
apps/web         Next.js app (App Router)
apps/api         NestJS REST API under /api/v1
packages/shared  Zod schemas and constants used by both apps
docs/            architecture, database and design guidelines
AGENTS.md        rules for AI coding agents
```

New here? Start with [`docs/PROJECT-OVERVIEW.md`](docs/PROJECT-OVERVIEW.md): scope, decisions, status and build order.

## Getting started

Requirements: Node 24 (see `.nvmrc`; 22.12+ works) and pnpm 10 (`corepack enable`).

```bash
pnpm install --frozen-lockfile
cp apps/api/.env.example apps/api/.env       # set MONGODB_URI
cp apps/web/.env.example apps/web/.env.local
pnpm dev                                     # web on :3000, api on :4000
```

MongoDB must be a replica set, because folder changes use transactions. MongoDB Atlas (free tier) works out of the box. A local `mongod` needs `--replSet rs0`; see [`docs/database-guidelines.md`](docs/database-guidelines.md).

Health check: http://localhost:4000/api/v1/health. Swagger is at http://localhost:4000/api/docs outside production.

The web app currently runs on in-memory sample data that resets on reload. Password prompts accept anything except `wrong`.

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm --filter @lifevault/api test:e2e   # starts a real MongoDB in memory; first run downloads it
pnpm audit --prod
```

## Roadmap

1. Login and sign-up (Better Auth), then connect the folder routes to the logged-in user
2. Document upload and download with Cloudflare R2
3. Expiry reminders by email
4. 2FA, data export and delete
5. Later: drag and drop reordering, family sharing, malware scanning

## Documentation

- [Project overview](docs/PROJECT-OVERVIEW.md)
- [Feature checklist](docs/FEATURE-CHECKLIST.md)
- [Backend architecture](docs/backend-architecture.md)
- [Database guidelines](docs/database-guidelines.md)
- [Frontend design guidelines](docs/frontend-design-guidelines.md)

## License

No license has been chosen yet, so all rights are reserved for now. Feel free to read the code and learn from it.
