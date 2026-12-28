# FilesVault

A secure vault for personal and family documents (DigiLocker-style) with expiry reminders.
Phase 1: single user, web-first, free-tier services only.

New here? Read `docs/PROJECT-OVERVIEW.md` first: scope, decisions, status and build order.
`docs/FEATURE-CHECKLIST.md` tracks every feature and screen.

## Layout

```
apps/web         Next.js 16 (App Router, Tailwind 4)
apps/api         NestJS 12 (ESM, Vitest), REST under /api/v1
packages/shared  Zod schemas and constants used by both apps
docs/            architecture and design guidelines (read before coding)
AGENTS.md        rules for AI coding agents (Copilot, Claude)
```

## Getting started

Requirements: Node 24 (see `.nvmrc`; 22.12+ works) and pnpm 10 (`corepack enable`).

```bash
pnpm install --frozen-lockfile
cp apps/api/.env.example apps/api/.env      # set MONGODB_URI (Atlas, or a local replica set: sign-up and folder changes use transactions)
                                            # and BETTER_AUTH_SECRET:  openssl rand -base64 48
cp apps/web/.env.example apps/web/.env.local
node scripts/generate-password-key.mjs      # paste one line into each of the two files above
pnpm dev                                    # web :3000, api :4000
```

Sign-up emails are not sent while developing: the confirmation and reset links are printed in the API terminal. Google sign-in appears when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set.

Check the API: http://localhost:4000/api/v1/health and Swagger at http://localhost:4000/api/docs (non-production).

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm --filter @filesvault/api test:e2e   # starts a real MongoDB in memory; the first run downloads it
pnpm audit --prod
```

## Next steps

1. Add secret scanning (gitleaks pre-commit) and CI.
2. Connect the web app's folder and document screens to the API (they still use sample data in the browser).
3. Storage, document upload, expiry reminders (`docs/database-guidelines.md`).

Done: accounts and sessions (`docs/backend-architecture.md`, "Accounts and sessions"), folder API, UI setup.

Security rules: `AGENTS.md`, OWASP Cheat Sheet Series (https://cheatsheetseries.owasp.org/).
