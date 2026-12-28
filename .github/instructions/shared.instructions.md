---
applyTo: 'packages/shared/**/*.ts'
---

# Shared package rules

- This is the API contract. Changing it needs approval.
- Use strict Zod objects that reject unknown fields, with length and size limits.
- No secrets and no server-only code: the browser imports this package.
- Every schema change needs a spec, including rejected input.
