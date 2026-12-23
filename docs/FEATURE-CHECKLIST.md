# LifeVault: Feature checklist

Every feature, screen and function, in every phase. Keep it current: update a line in the same change that changes the feature.
Last updated: 2026-12-23.

**How to read it**

- A box is ticked only when the item works for real, end to end.
- **UI: done** means the screen works on sample data in the browser. Nothing is saved: a page reload resets it.
- **Backend** covers the API, database, storage and jobs.

## 1. Accounts and sign-in

- [ ] Sign-up screen with profile fields · UI: to do · Backend: to do (fields still to be decided)
- [ ] Login screen with email and password · UI: to do · Backend: to do (only a placeholder page exists)
- [ ] Google sign-up and login · UI: to do · Backend: to do
- [ ] Email verification: sent, confirm and resend screens · UI: to do · Backend: to do
- [ ] Forgot password screen · UI: to do · Backend: to do
- [ ] Reset password screen · UI: to do · Backend: to do
- [ ] Sign out · UI: partly · Backend: to do (menu item only goes to the placeholder)
- [ ] Route protection: signed-out visitors cannot open the app · UI: to do · Backend: to do
- [ ] Login lockout after repeated failures, with a clear message · UI: to do · Backend: to do
- [ ] Generic wording that does not reveal whether an account exists · UI: to do · Backend: to do
- [ ] 2FA with TOTP: set up, verify at login, recovery codes (optional) · UI: to do · Backend: to do (Phase 1 or later is undecided)

## 2. App layout and navigation

- [x] Sidebar on desktop, slide-out menu on mobile · UI: done · Backend: not needed
- [ ] Collapsible sidebar · UI: to do · Backend: not needed
- [x] Header with search, reminders, theme and account menu · UI: done · Backend: not needed
- [x] Dark, light and system theme · UI: done · Backend: not needed
- [x] Skip to content link · UI: done · Backend: not needed
- [x] Browser tab title for each page · UI: done · Backend: not needed
- [x] Not found page · UI: done · Backend: not needed
- [x] Unexpected error page · UI: done · Backend: not needed
- [x] Phone layout from 360px wide · UI: done · Backend: not needed
- [x] Add to home screen (web manifest and icons) · UI: done · Backend: not needed
- [ ] Offline support (service worker) · UI: to do · Backend: not needed (not planned for Phase 1)

## 3. Dashboard

- [ ] Total documents · UI: done · Backend: to do
- [ ] Storage used · UI: done · Backend: to do
- [ ] Expiring in 30 days · UI: done · Backend: to do
- [ ] Expired count · UI: done · Backend: to do
- [ ] Needs attention list · UI: done · Backend: to do
- [ ] Recent uploads · UI: done · Backend: to do
- [ ] Top-level folders with counts, each opens its folder · UI: done · Backend: to do
- [ ] Recent activity with link to the full log · UI: done · Backend: to do
- [ ] Storage warning at 80% and 100% · UI: done · Backend: to do

## 4. Folders

- [ ] Predefined category folders · UI: done · Backend: to do (must be created for each new account)
- [ ] Folders page: a card for each top-level folder, with its document and subfolder counts · UI: done · Backend: to do
- [ ] Folder tree inside each folder: open and close in place, thread lines · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Breadcrumbs · UI: done · Backend: to do
- [ ] Create folder, with type · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Folder icon on every folder row in the tree: adds a subfolder right there · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Nested subfolders, 10 levels, same type as the parent · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Folders keep the order they were added · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Drag and drop to reorder folders · UI: to do · Backend: to do (later; the `position` field is ready. Needs a keyboard and button way to do the same: Move up, Move down)
- [ ] Drag and drop a folder or document into another folder · UI: to do · Backend: to do (later; the Move dialog does this today)
- [x] Arrow keys in the tree: up, down, open, close, Home, End · UI: done · Backend: not needed
- [x] Open all and close all, remembered while the tab is open · UI: done · Backend: not needed
- [ ] Limit of 500 folders per person · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Rename folder · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Delete folder: subfolders and documents go to trash with it, with Undo · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Move a folder, with everything in it, to another folder or the top level · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Folder-specific detail fields · UI: done · Backend: to do (rules are in `packages/shared`)

## 5. Documents

- [ ] Upload by button or drag and drop, several files at once · UI: done · Backend: to do
- [ ] Upload progress, cancel and retry · UI: done · Backend: to do
- [ ] Type, size and quota checks before upload · UI: done · Backend: to do (the server must repeat them)
- [ ] Preview PDF and images · UI: done · Backend: to do (PDF preview not yet tested in Safari or on phones)
- [ ] Download · UI: done · Backend: to do
- [ ] View details · UI: done · Backend: to do
- [ ] Edit title, expiry and folder details · UI: done · Backend: to do
- [ ] Move to another folder · UI: done · Backend: to do
- [ ] Replace file, keeping the old version · UI: done · Backend: to do
- [ ] Version history with download of earlier versions · UI: done · Backend: to do
- [ ] Restore an earlier version as current · UI: to do · Backend: to do (not in the brief)
- [ ] Move to trash, with Undo · UI: done · Backend: to do
- [ ] "Unscanned" label on every file · UI: done · Backend: to do
- [ ] Sensitive values hidden until you press Show · UI: done · Backend: to do

## 6. Finding and organising

- [ ] Global search (Ctrl or Cmd + K) · UI: done · Backend: to do
- [ ] Arrow-key navigation in search results · UI: to do · Backend: not needed
- [ ] Search folders and documents in the tree, showing where each match is · UI: done · Backend: to do
- [ ] Tags · UI: done · Backend: to do
- [ ] Notes · UI: done · Backend: to do
- [ ] Sort by date, name, expiry or size · UI: done · Backend: to do
- [ ] Filter by expiry and tag · UI: done · Backend: to do
- [ ] Pages for long lists · UI: to do · Backend: to do

## 7. Expiry and reminders

- [ ] Expiry date on a document · UI: done · Backend: to do
- [x] Expired and expiring labels · UI: done · Backend: not needed
- [ ] Default reminder time in Settings · UI: done · Backend: to do
- [ ] Reminder time for one document · UI: done · Backend: to do
- [ ] In-app reminders (bell in the header) · UI: done · Backend: to do
- [ ] Mark a reminder as seen or dismiss it · UI: to do · Backend: to do
- [ ] Email reminders with a daily job · UI: not needed · Backend: to do

## 8. Trash and storage

- [ ] Trash list, showing the folder each file came from · UI: done · Backend: to do
- [ ] Restore a folder with its whole structure, empty subfolders included · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Restore one document out of a deleted folder · UI: done · Backend: to do
- [ ] Delete a folder permanently, after entering the password · UI: done · Backend: partly (service and tests ready in `apps/api`; routes need login)
- [ ] Delete permanently, after entering the password · UI: done · Backend: to do
- [ ] Empty the whole trash · UI: to do · Backend: to do
- [ ] Automatic permanent delete after 30 days · UI: not needed · Backend: to do
- [ ] Storage meter · UI: done · Backend: to do
- [ ] 100 MB quota per user, 20 MB per file · UI: done · Backend: to do

## 9. Activity log

- [ ] Activity page, newest first, with a filter · UI: done · Backend: to do
- [ ] Log cannot be edited or deleted · UI: done · Backend: to do
- [ ] Records: login and failed login · UI: done · Backend: to do
- [ ] Records: password change · UI: done · Backend: to do
- [ ] Records: upload, view, download, replace, delete · UI: done · Backend: to do
- [ ] Records: edit, move, trash, restore, folder changes, export · UI: done · Backend: to do

## 10. Settings

- [ ] Edit profile name · UI: done · Backend: to do
- [ ] Change email address · UI: to do · Backend: to do (not in the brief)
- [ ] Change password · UI: done · Backend: to do
- [ ] List of signed-in devices · UI: done · Backend: to do
- [ ] Sign out one device or all other devices · UI: done · Backend: to do
- [ ] Ask for the password again before sensitive actions · UI: done · Backend: to do
- [ ] Export my data · UI: done · Backend: to do (details only, not the files)
- [ ] Delete account · UI: done · Backend: to do
- [ ] Theme and reminder settings · UI: done · Backend: to do

## 11. Security

- [ ] Private bucket, no public links · UI: not needed · Backend: to do
- [ ] Short-lived presigned links for upload and download · UI: not needed · Backend: to do
- [ ] Ownership check on every request · UI: not needed · Backend: to do
- [ ] HTTPS and HSTS · UI: not needed · Backend: partly (HSTS header is set; needs deployment)
- [ ] Encryption at rest · UI: not needed · Backend: to do
- [ ] File checks: size, type, magic bytes, safe file name, random storage key · UI: not needed · Backend: to do
- [ ] SHA-256 checksum for each file · UI: not needed · Backend: to do
- [ ] Argon2id password hashing · UI: not needed · Backend: to do
- [ ] Revocable sessions in httpOnly cookies · UI: not needed · Backend: to do
- [ ] Routes protected by default · UI: not needed · Backend: to do (`@Public()` exists, the auth guard does not)
- [ ] CSRF protection · UI: not needed · Backend: to do
- [ ] Rate limiting · UI: not needed · Backend: partly (global limit only; stricter limits for login and upload to do)
- [ ] Login lockout · UI: not needed · Backend: to do
- [x] Helmet and strict CORS · UI: not needed · Backend: done
- [ ] Input validation with Zod on every route · UI: partly · Backend: partly (shared rules exist, no feature routes yet)
- [ ] NoSQL injection protection · UI: not needed · Backend: to do
- [x] Errors never expose internals · UI: done · Backend: done
- [ ] Content Security Policy · UI: to do · Backend: to do
- [ ] No Aadhaar or PAN fields or extraction (keep it that way) · UI: done · Backend: to do (applies to schemas not yet written)
- [ ] Database and storage backups · UI: not needed · Backend: to do
- [ ] Privacy notice and DPDP review · UI: to do · Backend: to do

## 12. Quality, tooling and launch

- [ ] Database schemas and indexes (users, folders, documents, versions, audit logs, reminders) · UI: not needed · Backend: partly (folders done)
- [ ] `ownerId` and `familyId` on every record · UI: not needed · Backend: to do
- [ ] REST API under `/api/v1` with Swagger · UI: not needed · Backend: partly (health check only)
- [ ] Storage provider interface (R2 now, S3 later) · UI: not needed · Backend: to do
- [ ] Web app connected to the API instead of sample data · UI: to do · Backend: to do
- [x] Unit tests for shared rules and web logic · UI: done · Backend: not needed
- [ ] API tests · UI: not needed · Backend: partly (health, config and the folder tree on a real MongoDB)
- [ ] Browser end-to-end tests saved in the repo · UI: to do · Backend: not needed
- [ ] Keyboard-only and screen reader check · UI: to do · Backend: not needed
- [ ] 44px touch targets everywhere on phones · UI: partly · Backend: not needed (some small buttons, such as removing a tag, are smaller)
- [ ] Move focus to the first invalid field in forms · UI: partly · Backend: not needed
- [ ] First git commit · UI: not needed · Backend: to do
- [ ] CI, secret scanning, dependency and code scanning, dead code check · UI: to do · Backend: to do
- [ ] Deploy: Vercel, Render, MongoDB Atlas, R2, Resend · UI: to do · Backend: to do
- [ ] Usage alerts on R2 and other free tiers · UI: not needed · Backend: to do

## 13. Later phases (not Phase 1)

- [ ] Family sharing: invite members, roles, shared folders (Phase 2)
- [ ] Malware scanning with ClamAV (Phase 2)
- [ ] Mobile app with React Native or Expo: token login, native Google sign-in, camera and file picker, push notifications, biometric lock
- [ ] eSign
- [ ] Reading text from documents (OCR) and AI features
- [ ] Live updates and online status
- [ ] DigiLocker integration
- [ ] Emergency access

Aadhaar is out of scope. LifeVault never stores or extracts Aadhaar or PAN numbers.
