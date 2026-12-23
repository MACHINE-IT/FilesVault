# Frontend design guidelines

Applies to `apps/web`. Read with `AGENTS.md`. The goal: a calm, trustworthy, accessible interface for sensitive documents, in light and dark themes, usable from a phone.

## 1. Why shadcn/ui (and what it costs)

- Components are copied into the repo (`components/ui`), so you own and can edit the code. Interactive ones sit on Radix primitives, which handle ARIA, keyboard navigation, and focus management.
- Theming is CSS variables plus Tailwind, which fits `next-themes` for light and dark.
- Trade-off: updates are not automatic. Re-add a component with the CLI to pick up fixes, and keep local edits to `components/ui` small and commented.
- Add components with `npx shadcn@latest add <name>`. Do not paste component code from random sources.

## 2. Principles

1. **Trust first.** Plain language, no clutter, clear feedback after every action. People store passports and medical records here.
2. **Clarity over decoration.** One primary action per screen area. Strong hierarchy, generous spacing.
3. **Never leave the user guessing.** Every action has a visible loading, success, and failure state.
4. **Accessible by default.** WCAG 2.2 AA is the floor, not a polish pass.
5. **Mobile-first.** Design at 360px wide first. The same layout later becomes the PWA or mobile app.

## 3. Design tokens

- Colors come only from semantic tokens: `background`, `foreground`, `card`, `muted`, `muted-foreground`, `primary`, `destructive`, `border`, `input`, `ring`. Define them as CSS variables in `app/globals.css` for `:root` and `.dark`.
- Never hardcode hex values in components. Never use `!important`.
- Status colors (add as tokens): `success`, `warning`, `info`. Expiry status mapping:

| State | Treatment |
|---|---|
| Valid | neutral badge, no emphasis |
| Expiring within 30 days | `warning` badge with clock icon and text ("Expires in 12 days") |
| Expired | `destructive` badge with alert icon and text ("Expired") |

- Status is never color alone. Always pair with an icon and text.
- Spacing: Tailwind's 4px scale. Prefer `gap-*` and `space-y-*` over ad-hoc margins. Page padding `p-4` on mobile, `p-6` on desktop.
- Radius: one base radius token. Do not mix sharp and rounded styles.
- Type: one sans font loaded with `next/font`. Scale: page title `text-2xl font-semibold`, section `text-lg font-medium`, body `text-sm` or `text-base`, helper `text-sm text-muted-foreground`.
- Check contrast in both themes. Normal text needs at least 4.5:1.

## 4. Layout

- **App shell:** collapsible sidebar (shadcn `Sidebar`) on desktop; bottom bar or sheet menu on mobile. Header holds the global search (shadcn `Command`), theme toggle, and user menu.
- **Dashboard:** responsive card grid. Cards: total documents, storage used (`Progress`), expiring soon, recent uploads, category breakdown, recent activity.
- **Folders:** breadcrumbs for nesting. Category folders show their icon and color accent consistently.
- **Content width:** cap reading content at about `max-w-5xl`. Tables scroll horizontally on small screens rather than breaking layout.

## 5. Component map

| Need | Use |
|---|---|
| Buttons, inputs, selects, checkboxes | shadcn primitives, with `Label` always attached |
| Forms | `Form` + React Hook Form + shared Zod schema |
| Lists of documents | `Table` or card list; empty state with a clear call to action |
| Confirmation of destructive action | `AlertDialog`, naming what will happen ("Move 'Passport' to trash") |
| Side panels (details, filters) | `Sheet` |
| Global search | `Command` in a `Dialog` |
| Feedback | `Sonner` toasts for success; inline `Alert` for errors that need action |
| Loading | `Skeleton` shaped like the final content |
| Storage meter | `Progress` with text ("42 MB of 100 MB") |
| Tabs, filters | `Tabs`, `ToggleGroup` |

Keep app-level composites in `components/` and feature code in `features/<name>/`. Do not fork a primitive when a variant (`cva`) will do.

## 6. Key patterns

**Upload.** Drag-and-drop zone plus a button (works by keyboard). Show per-file progress, cancel, and retry. Validate size and type on the client for speed; the server remains authoritative and its errors must be displayed clearly. Show allowed types and the size limit next to the control.

**Preview.** Open PDFs and images in a dialog or full-page viewer. Previews load from short-lived URLs that may expire: handle the expiry by fetching a fresh URL, not by caching one.

**Folder tree.** The Folders page shows top-level folders as cards with counts. Inside a folder, subfolders and documents show as one thread (`features/vault/components/vault-tree.tsx`). Rules: folders first in stored order, then documents. The arrow opens a folder in place, the name opens its page. Every folder row shows the add-subfolder icon at all times, never only on hover. A new folder is named in place, then gets focus. It is a nested list with real buttons and links, not `role="tree"`, because the rows hold several controls. Arrow keys are an extra: Tab must keep reaching everything. Phones stop indenting after 4 levels and name the parent instead.

**Sensitive values.** Policy numbers, vehicle numbers and similar metadata are masked by default with an explicit "Show" control. Do not put them in page titles, URLs, toasts, or analytics.

**Destructive actions.** Delete moves to trash first with an "Undo" in the toast. Permanent delete, account delete, and data export require a confirmation dialog and, where the API demands it, a password re-entry (fresh session).

**Re-authentication.** When the API says the session is not fresh, show a password dialog and retry the action. Do not silently fail.

**Empty, loading, error.** Every list and card has all three. Empty states explain what belongs here and offer the next step. Errors say what happened and how to fix it, in plain words.

**Forms.** Labels above inputs, helper text below. Validate on submit and on blur after first touch. Show errors inline, move focus to the first invalid field, and keep the submit button label while loading (add a spinner, do not replace the text). Never block paste. Set correct `autocomplete` and `type`.

## 7. Accessibility checklist (every PR)

- Everything works with the keyboard alone. Tab order matches visual order.
- Focus is always visible. Use `focus-visible:ring-*`. Never `outline-none` without a replacement.
- Dialogs trap focus, close on Escape, and return focus to the trigger (Radix does this; do not break it).
- Icon-only buttons have `aria-label`. Images have `alt` (empty `alt=""` if decorative).
- Prefer native elements (`button`, `a`, `label`) before adding ARIA.
- Touch targets are at least 24px, and 44px on mobile.
- Respect `prefers-reduced-motion`. Keep animations short and purposeful.
- Page has one `h1` and a logical heading order. Route changes update the document title.
- Test with a screen reader at least on the upload, login, and delete flows before launch.

## 8. Performance and stability

- Server Components by default. Client components only where state or events are needed.
- `next/image` with explicit width and height to prevent layout shift. Lazy-load below-the-fold content.
- Avoid large client libraries. Check bundle impact before adding a dependency.
- Fetch with TanStack Query. Show cached data while revalidating. Set sensible `staleTime`.
- Persist useful UI state in the URL (search text, filters, current folder) so links and the back button work.

## 9. Security rules for the UI

- No `dangerouslySetInnerHTML`. Titles, notes, and tags render as text.
- No tokens, personal data, or document content in `localStorage`, URLs, or logs.
- Only `NEXT_PUBLIC_` variables reach the browser, and never a secret.
- Treat Server Actions as public endpoints: validate arguments and check the session inside.
- Proxy and middleware redirects are UX only. The API enforces access.
- Add a CSP with nonces and the standard security headers. Allow the file storage domain only where previews need it.
- Validate any URL before using it in an `href`.

## 10. Copy and tone

- Sentence case. Buttons name the action: "Upload document", "Move to trash", not "OK" or "Submit".
- Errors: what happened, then what to do. Never blame the user.
- Auth screens use generic wording that does not reveal whether an account exists.
- Dates in the user's locale; show absolute dates for expiry with the relative time beside it.

## 11. Definition of done for a screen

Light and dark checked. 360px and desktop checked. Keyboard-only pass. Loading, empty, error, and success states exist. No hardcoded colors. Lint, typecheck, and tests pass.

## References

- shadcn/ui theming: https://ui.shadcn.com/docs/theming
- Vercel Web Interface Guidelines: https://vercel.com/design/guidelines
- Next.js data security guide: https://nextjs.org/docs/app/guides/data-security
- OWASP Next.js Security and Content Security Policy cheat sheets: https://cheatsheetseries.owasp.org/
- WCAG 2.2 quick reference: https://www.w3.org/WAI/WCAG22/quickref/
