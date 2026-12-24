---
applyTo: 'apps/web/**/*.{ts,tsx,css}'
---

# Web rules

- No `dangerouslySetInnerHTML`. No tokens or document data in `localStorage`.
- Do not loosen the CSP in `proxy.ts` or `next.config.ts` without approval.
- Use design tokens and existing components. Label every control.
- Details: `docs/frontend-design-guidelines.md`, `apps/web/AGENTS.md`.
