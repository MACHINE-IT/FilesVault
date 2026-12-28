# FilesVault: Secure vault design (draft for review)

Date: 2026-12-24. No code has been written for this. Read with [india-compliance-checklist.md](india-compliance-checklist.md).

Labels: **[Decided]** you agreed it. **[Proposed]** needs your yes (all are listed in section 13).

## 1. The promise

- **[Decided]** Documents, names, extracted text and the search index are encrypted on the user's device. The server never receives a key that opens them.
- **[Decided]** Search runs on the device; the encrypted index syncs between devices.
- **[Decided]** No AI assistant for now. The app is open to all ages.

What it does not protect against: a weak passphrase, an infected device, or changed web code that captures the passphrase (our server delivers that code). Say this honestly in the privacy policy. Never write "nobody can ever read your files".

### What the server still sees

Email, name, age group, folder tree shape, number and size of files, times, IP addresses, devices, expiry dates of users who opt in to email reminders, and later who shares with whom.

Everything else is encrypted, including folder category, file type, tags, notes and folder metadata.

## 2. Keys [Proposed]

```
vault passphrase --Argon2id--> passphrase key --wraps--> Vault Key (random, 256-bit)
recovery key (random) --HKDF--> recovery wrap key --wraps--> Vault Key

Vault Key      --wraps--> top-level folder keys, private key of the user's key pair
folder key     --wraps--> subfolder keys, document keys
document key   --encrypts--> one file version, its details, its extracted text
```

- The passphrase is separate from the login password, is never sent in any request, and must not use a field name in `PASSWORD_FIELDS`. Add a test that proves no request carries it.
- AES-256-GCM, a fresh random 96-bit IV for every encryption, a fresh key for every file version.
- Bind each ciphertext to its owner, record id, version and purpose (GCM additional data), so the server cannot swap one record for another.
- Every encrypted value carries a format version and algorithm name.
- Argon2id: store salt and parameters with the wrapped key. Proposed start: 64 MiB, 3 passes, then measure on a cheap phone. Never go below the OWASP minimum (19 MiB, 2 passes). A stolen database allows offline guessing, so require a long passphrase and show a strength meter.
- Create the user's key pair at setup even though sharing comes later, so no migration is needed.
- Unlocked keys stay in memory as non-extractable `CryptoKey`s. Lock after 10 idle minutes and on sign-out. Nothing in `localStorage`. A page reload locks the vault.
- Changing the passphrase rewraps the Vault Key only. If the Vault Key itself may be exposed, everything must be rewrapped.

## 3. Recovery [Proposed]

- **Recovery key:** created at setup, shown once, printable. The user re-enters part of it, and ticks "I understand FilesVault cannot recover my files".
- **No email recovery of files.** Resetting the account password restores sign-in, not the files.
- **Family recovery contacts:** needs a second account, so build it with family sharing (Phase 2). Design: the Vault Key is wrapped for the contact's public key; release needs a request, a 7-day wait and notice to the owner, who can cancel. Honest limit: a dishonest server and contact acting together could open the vault. A 2-of-3 split between contacts reduces this.
- Lost passphrase, recovery key and contacts means the files are gone.

## 4. Sharing (Phase 2) [Proposed]

- The folder or document key is wrapped separately for each person's public key.
- Users must be able to compare a short key fingerprint, otherwise the server could substitute its own public key.
- Removing a person rotates the folder key for later files. What they already downloaded stays with them.

## 5. What changes in the current code

This is the part to read carefully. The folder backend and several rules assume the server can read data.

| Today | Problem | Change |
|---|---|---|
| Folder `name` and `nameKey` stored readable, unique index on `nameKey` | Names must be encrypted | Store `encName` and a `nameTag` = HMAC(key derived from the parent's key, `folderNameKey(name)`). Unique index moves to `nameTag` |
| `AccountDataService.provision` creates 7 starter folders on the server at sign-up | Server has no key then | The web app creates them at vault setup |
| Server applies category to subfolders and renames clashes (`uniqueFolderName`) | Server cannot read either | Client does it and sends new `nameTag`s and wrapped keys with move and restore |
| Server validates titles, tags, notes and metadata | It only sees ciphertext | Client validates with the same shared Zod schemas, again after decrypting. Server strictly validates the envelope and its size |
| Server checks MIME type and magic bytes | Same | Client checks. Server checks auth, quota and size only. **It cannot prove what was uploaded** |
| Planned MongoDB text index for search | Nothing to index | Search on the device (section 7) |
| Mock activity log shows names | Log must not hold names | Log ids only; the client shows names |
| Dashboard planned as server aggregation | Expiry and category are encrypted | Server gives counts and bytes; the client works out the rest |

`AGENTS.md` says to validate every external input with the shared schema and never to store or extract Aadhaar or PAN. Both rules need new wording for encrypted data. Changing `AGENTS.md`, schemas and the API contract is "ask first".

Existing folder records are development data. Delete them rather than migrate, if no real user has data.

## 6. Data model changes

| Collection | Holds |
|---|---|
| `vaults` (new) | owner, KDF salt and parameters, Vault Key wrapped by passphrase and by recovery key, public key, wrapped private key, format version |
| `folders` | `encName`, `nameTag`, `wrappedKey`; remove `name`, `nameKey`, `category` |
| `documents` | `folderId`, `wrappedKey`, `encDetails` (title, file name, type, tags, notes, metadata, expiry), `storageBytes`, `deletedAt` |
| `documentVersions` | random `storageKey`, encrypted size, SHA-256 of the encrypted bytes, wrapped key, `encText` object key |
| `reminders` | owner, document id, date. Only for users who opted in |
| `consents` (new) | notice version, purpose, time, withdrawal |
| `deletedAccounts` (new) | only what law makes us keep, with a purge date |

Extracted text goes to R2 as its own encrypted object, so lists stay small.

## 7. Search and key details

- After unlock, the device downloads `encDetails`, decrypts and searches in memory. At a 100 MB quota this needs no searchable-encryption scheme.
- "Encrypted index" means the encrypted details and text that sync. The index is built in memory on each device.
- **[Proposed]** Phase 1 text comes from digital PDF and DOCX files only. Reading photos and scans (OCR) stays out, as in the brief.
- **[Proposed]** Key details are typed by the user. Medical bill totals need new `billAmount` and `billDate` fields; `medical` has only `patientName` today.

### Aadhaar and PAN

Extracted text would otherwise copy these numbers. Before saving text, titles or notes, the device removes strings that look like them (12-digit Aadhaar pattern, `AAAAA9999A` PAN pattern). No schema gets a field for them. Pattern matching can miss some, so do not promise it. The uploaded file itself is unchanged; suggest a masked Aadhaar at upload.

## 8. Upload and download

1. Device checks type, size and first bytes, extracts and cleans text, creates a document key, encrypts file, details and text.
2. API checks session, ownership and quota, creates a pending record with random storage keys, returns short-lived upload URLs with the length signed. The object type is `application/octet-stream`.
3. Device uploads to R2.
4. Device calls confirm. API checks size, records the checksum, updates quota atomically.
5. Download: ownership check, audit entry, short-lived URL, decrypt on device, open from a `blob:` URL.

Unconfirmed uploads are deleted by a job. Export: the device builds a decrypted ZIP with a manifest.

## 9. Reminders

- **[Proposed]** Email is opt-in and off by default. The server then holds the date and a document id, never the name. The email says "a document in your vault expires on <date>".
- Without opt-in, reminders appear in the app after unlock.
- **Problem:** a free Render service sleeps after 15 idle minutes, so `node-cron` will miss runs. Use an outside scheduler (for example a GitHub Actions schedule) calling a protected endpoint. That adds a secret env var.

## 10. Files are not virus scanned [Proposed]

Drop the planned server-side ClamAV scan. Keep the "Unscanned" label. Never render uploaded HTML or SVG, keep the four allowed types, and warn before opening a file shared by someone else.

## 11. All ages

- Ask an age group at sign-up with a neutral question, and store no more than needed.
- **[Proposed]** An under-18 account stays inactive until a parent with their own verified adult account approves it. This must work before 13 May 2027. How adulthood is proved is a lawyer question.
- No ads, analytics profiling or behaviour tracking for anyone.

## 12. Security settings to change (all "ask first")

- CSP in `apps/web/proxy.ts`: add the R2 origin to `connect-src`; `'wasm-unsafe-eval'` for Argon2id in the browser; `frame-src blob:` for PDF preview. The current policy has no `frame-src`, so **check whether the preview is already blocked**.
- R2 bucket CORS limited to the web origin.
- New dependencies: a browser Argon2id library, PDF text extraction, DOCX text extraction.
- No third-party scripts. Protect GitHub, Vercel, Render and Cloudflare accounts with 2FA, since whoever can deploy can change the encryption code.

OWASP sheets to follow: Cryptographic Storage, Key Management, Password Storage, File Upload, Content Security Policy, Logging, User Privacy Protection. Get an outside review of the key handling before real users.

## 13. Please confirm

| # | Question | My recommendation |
|---|---|---|
| 1 | Separate vault passphrase and recovery key? | Yes |
| 2 | No email recovery of files? | Yes |
| 3 | Family recovery contacts in Phase 2, not Phase 1? | Yes |
| 4 | Sharing with a separately wrapped key per person, using folder keys from the start? | Yes |
| 5 | Parent approval for under-18s? | Yes |
| 6 | Saved key details for reminders and bill totals, typed by the user? | Yes |
| 7 | Email reminders opt-in, with readable expiry date? | Yes |
| 8 | No server-side virus scan? | Yes, state it in the terms |
| 9 | OCR left out of Phase 1? | Yes |
| 10 | Category and file type encrypted too? | Yes |

## 14. Build order

The 6 to 8 week time-box was set before encryption. Expect to need more.

1. Crypto module with test vectors, `vaults` collection, setup and unlock screens.
2. Rework folders for encrypted names.
3. Storage provider, documents, versions, trash.
4. Search, export, account deletion with retention.
5. Audit log, reminders.
6. Legal pages, consent, age step, then deploy.
7. Phase 2: sharing, recovery contacts, OCR.
