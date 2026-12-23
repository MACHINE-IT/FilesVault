# Backend architecture

Applies to `apps/api` (NestJS, Express adapter, REST under `/api/v1`). Read with `AGENTS.md` and `docs/database-guidelines.md`.

## 1. Structure

Organize by feature, not by technical layer. One folder per domain, with its controller, service, DTOs, and tests together.

```
apps/api/src/
├── main.ts                 # Helmet, CORS, cookie handling, versioning, Swagger, trust proxy
├── app.module.ts
├── common/                 # cross-cutting: guards, decorators, interceptors, pipes, filters
├── config/                 # env validation (Zod), category metadata config
├── database/               # Mongoose schemas (*.schema.ts)
└── modules/
    ├── auth/  users/  sessions/
    ├── folders/  documents/  versions/  trash/
    ├── storage/            # the only module that touches R2
    ├── mail/               # the only module that sends email
    ├── reminders/  notifications/  dashboard/  audit/
```

Rules:
- Export from a module only what other modules inject. No circular dependencies; if two modules need each other, extract the shared piece.
- Controllers are thin: parse input, call one service method, return a DTO. No business logic, no database calls.
- Services hold the logic and always take the current user explicitly.
- Shared types and Zod schemas live in `packages/shared`, used by both API and web.

## 2. Request pipeline (order matters)

1. HTTPS only, HSTS, `trust proxy` set so IPs are real behind Render.
2. Helmet, then strict CORS (exact origin allowlist, credentials on, never `*`).
3. Rate limiting: a global limit, with stricter limits on login, signup, reset, verification resend, and presign routes.
4. CSRF defense for cookie clients: `SameSite=Lax`, origin checking, JSON-only on state changes.
5. Global auth guard, deny by default. Public routes opt in with `@Public()`.
6. Validation pipe using Zod. Reject unknown fields.
7. Fresh-session guard on sensitive routes.
8. Controller, service, database.
9. Audit interceptor writes the append-only record.
10. Global exception filter shapes every error. No stack traces or internals leave the API.

## 3. Validation and DTOs

- One Zod schema per request body, query, and params, defined in `packages/shared`. Use Nest 12's built-in Standard Schema validation: `app.useGlobalPipes(new StandardSchemaValidationPipe())` and `@Body({ schema })`, `@Query({ schema })`, `@Param('id', { schema })`.
- Schemas are strict: unknown keys fail. Strings that become IDs are validated as ObjectIds before they reach a query.
- Never pass `req.body` or `req.query` into a database filter. Build the filter explicitly from validated fields.
- Responses are DTOs mapped from documents. Never expose `passwordHash`, internal flags, storage keys, or other users' data.
- Version the API in the URL (`/api/v1`). Breaking changes need `/v2`, not a silent change.

## 4. Authorization and ownership

- Every read and write includes the owner: `{ _id, ownerId: user.id }`.
- Missing and foreign resources both return 404.
- Keep one helper for owner-scoped queries so the rule lives in one place.
- Authorization is checked in the service, not only in guards or the frontend.

## 5. Errors

- Use NestJS HTTP exceptions and one global exception filter.
- Standard error body: `{ statusCode, code, message, requestId }`. `code` is a stable machine-readable string. Details for validation errors list field paths.
- Auth errors are generic. Never reveal whether an account exists.
- Log the full error server-side with the request ID. Return only the safe part.

## 6. Logging and audit

- Structured logs with a request ID. Redact tokens, cookies, passwords, and authorization headers.
- Never log document contents, filenames from users, or metadata values.
- Audit entries (append-only): login, failed login, upload, view, download, replace, delete, password change. Store user, action, target, IP, user agent, time. No sensitive payloads.
- There is no update or delete route for audit logs.

## 7. Upload and download flow

Upload:
1. Client asks for a presigned PUT: the API checks auth, quota, size, and declared type, creates a pending record with a random storage key, and returns a short-lived URL.
2. Client uploads directly to storage.
3. Client calls confirm. The API checks the object exists, size matches, reads the first bytes for the magic-byte check, computes SHA-256, then creates the version record and updates quota in one atomic step.
4. Pending uploads that are never confirmed are cleaned up by a scheduled job.

Download:
1. API checks auth and ownership, requires a fresh session where specified, writes the audit entry, then returns a presigned GET that is short-lived.
2. Presigned URLs are never stored and never logged.

Storage sits behind a `StorageProvider` interface (presign upload and download, head, read bytes, delete). R2 and S3 share one S3-compatible implementation configured by env vars. The database stores only the random key and an optional provider name.

## 8. Transactions and consistency

- Replace-document (new version, flip current, update document, adjust quota) must be atomic: use a transaction.
- Quota changes use a single conditional atomic update, not read-then-write.
- Background jobs are idempotent: running twice must not double-send reminders or double-delete.

## 9. Configuration and secrets

- All env vars are validated at startup with Zod. The app refuses to boot with missing or malformed config.
- Secrets come from the host's secret store. Never commit them. Never log them.
- Rotate keys when a person with access leaves or when exposure is suspected.

## 10. Jobs (node-cron)

- Reminder scan: query `{ status: 'pending', remindAt <= now }`, send, mark sent. Safe to run twice.
- Trash purge: delete the storage object first, then the database records, after the 30-day window.
- Pending-upload cleanup.
- Jobs log their outcome and failures. A failed run must not stop the next one.

## 11. Pagination, filtering, search

- List endpoints are paginated (cursor-based preferred). Enforce a maximum page size.
- Sort and filter fields come from an allowlist.
- Search results are always owner-scoped, whatever the query.

## 12. Testing

- Unit-test services. E2E-test every endpoint with supertest (Vitest) and an in-memory Mongo.
- Every protected endpoint has tests for: unauthenticated, wrong owner (404), invalid body, and the happy path.
- Reuse the production global pipes and filters in tests so tests match reality.
- Fake R2 and Resend behind their interfaces.

## 13. Definition of done for an endpoint

Zod schema in shared. Owner-scoped query. DTO response. Audit entry if audited. Rate limit set. Swagger documented. Unit and e2e tests including negative cases. Lint, typecheck, and tests pass.

## References

- NestJS documentation, security section: https://docs.nestjs.com/
- OWASP Cheat Sheet Series: Authorization, Input Validation, REST Security, Logging, Error Handling, NoSQL Security, Node.js Security, File Upload: https://cheatsheetseries.owasp.org/
- awesome-copilot NestJS instructions: https://awesome-copilot.github.com/instruction/nestjs/
