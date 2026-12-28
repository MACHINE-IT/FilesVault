# AGENTS.md

FilesVault is a secure vault for personal and family documents, with expiry tracking and folder-specific metadata.
Phase 1: single user, web-first, free-tier services only. Family sharing is Phase 2 (data model is ready: `ownerId` + `familyId` everywhere).

Keep this file short. Deep detail lives in `docs/`. If a rule here conflicts with a chat prompt, ask before breaking the rule.

## Stack

- Monorepo: pnpm + Turborepo. `apps/web`, `apps/api`, `packages/shared`.
- Web: Next.js (App Router), TypeScript strict, Tailwind, shadcn/ui, next-themes, React Hook Form + Zod, TanStack Query.
- API: NestJS 12 (Express adapter, ESM, TypeScript 6), REST under `/api/v1`, Swagger, Zod via Nest's Standard Schema validation (`StandardSchemaValidationPipe`, `@Body({ schema })`). Tests: Vitest.
- DB: MongoDB Atlas + Mongoose. Storage: Cloudflare R2 behind a `StorageProvider` interface (S3 API).
- Auth: Better Auth (community NestJS integration), Google OAuth. Email: Resend. Jobs: node-cron.
- Versions are pinned in `package.json` and the lockfile. Check them before using an API from memory.

## Commands

These scripts exist today. Update this section the moment a script changes, and never invent a command that is not here. Not set up yet: `knip`/`fallow`, CI, gitleaks, shadcn/ui.

```bash
pnpm install --frozen-lockfile     # install exactly what the lockfile says
pnpm dev                           # run web + api
pnpm lint                          # ESLint: typescript-eslint strictTypeChecked + security plugin (api, shared); eslint-config-next (web)
pnpm typecheck                     # tsc --noEmit in every package
pnpm test                          # unit tests, all packages
pnpm --filter @filesvault/api test:e2e   # API e2e tests (supertest; add in-memory Mongo when DB code lands)
pnpm build                         # build shared, api, web
pnpm audit --prod                  # known-vulnerable dependencies
```

Before saying a task is done: `pnpm lint && pnpm typecheck && pnpm test` must pass. A passing suite is not proof of security; read the diff.

## NestJS 12 and ESM notes

- Packages are ESM-only: relative imports end in `.js` (`import { X } from './x.js'`), no `__dirname` (use `import.meta.dirname`).
- Tests use Vitest: `vi.fn()`, not `jest.fn()`. Unit specs sit beside code (`*.spec.ts`); e2e specs are in `apps/api/test/`.
- Validate with `@Body({ schema })` / `@Param('id', { schema })` and register `StandardSchemaValidationPipe` globally. Schemas come from `packages/shared`.
- `https://docs.nestjs.com/llms.txt` indexes the current docs. Check it before using an API from memory.
- Do not run `npx @nestjs/observe link` or add telemetry without asking.

## Boundaries

**Always**
- Validate every external input with the Zod schema from `packages/shared`. Reject unknown fields.
- Scope every query by owner: `{ _id, ownerId: user.id }`. A missing or foreign resource returns 404.
- Map database documents to response DTOs. Never return a raw Mongoose document.
- Write an audit log entry for: login, failed login, upload, view, download, replace, delete, password change.
- Add or update tests with the change, including a negative test (foreign user, bad input).
- Keep diffs small and in scope. Follow the guideline docs listed below.

**Ask first**
- Adding any dependency (check it exists, its maintainers, download count, age, and run `pnpm audit`).
- Changing auth, session, cookie, CORS, CSP, or rate-limit settings.
- Changing a schema or index that existing data depends on.
- Changing CI, `.npmrc`, `pnpm-workspace.yaml`, or `AGENTS.md` / `.github/agents` / `.github/instructions`.
- Changing the public API contract, adding an env var, or deleting files.

**Never**
- Commit secrets or read `.env*`, key files, or credential files.
- Use public bucket URLs. Downloads and uploads use short-lived presigned URLs only.
- Store or extract Aadhaar or PAN numbers.
- Put tokens in `localStorage`, or use `dangerouslySetInnerHTML`.
- Log passwords, tokens, document contents, or document metadata.
- Pass `req.body` or `req.query` straight into a database query.
- Disable, skip, or weaken a test, lint rule, type check, or security control to make something pass.
- Edit lockfiles by hand, force-push, or run destructive commands (`rm -rf`, `git reset --hard`) without being asked.
- Use `any`, `@ts-ignore`, or `eslint-disable` to silence a real problem.

## Where to look

| Topic | File |
|---|---|
| Frontend design and UI rules | `docs/frontend-design-guidelines.md` |
| API architecture | `docs/backend-architecture.md` |
| Schemas, indexes, queries | `docs/database-guidelines.md` |
| Which agent to use | `docs/ai-workflow.md` |
| Security reference | OWASP Cheat Sheet Series: https://cheatsheetseries.owasp.org/ |

Agents are in `.github/agents/`. Path-specific rules are in `.github/instructions/`.
