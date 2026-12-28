---
applyTo: 'apps/api/**/*.ts'
---

# API rules

- ESM: relative imports end in `.js`. No `__dirname`.
- Validate with `@Body({ schema })` and `@Param(..., { schema })`, using schemas from `packages/shared`.
- Scope queries by `ownerId`; a foreign resource returns 404. Never pass `req.body` or `req.query` into a query.
- No `any`, `@ts-ignore` or `eslint-disable` to hide a problem.
- Details: `docs/backend-architecture.md`, `docs/database-guidelines.md`.
