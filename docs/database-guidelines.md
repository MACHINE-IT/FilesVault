# Database guidelines

Applies to MongoDB (Atlas) with Mongoose. Read with `docs/backend-architecture.md`.

## 1. Design from access patterns

Before writing a schema, list the queries: what filters, what sorts, how often. Model the data so those queries are cheap. MongoDB's flexible schema does not remove the need to design; it is easier to design early than to change a large production collection later.

## 2. Embed or reference

- **Embed** when data is read together, belongs to one parent, and stays small and bounded. Example: a document's tag list, a small metadata object.
- **Reference** when data is large, changes independently, grows without bound, or is shared. Example: document versions, audit logs, reminders, notifications.
- **Never use an unbounded array.** It can exceed the 16 MB document limit and slows indexes. Use a separate collection and reference by ID.
- Duplicating data is acceptable if it rarely changes and saves a lookup. If it changes often, reference it instead.

## 3. Collections (Phase 1)

Better Auth owns `user`, `session`, `account`, and `verification`. Extend the user through Better Auth's configuration (additional fields). Do not edit those collections by hand.

| Collection | Notes |
|---|---|
| `loginAttempts` | failed sign-ins per HMAC of the email, with a TTL. No addresses stored |
| `reauthStamps` | when a session last entered its password, with a TTL |
| `rateLimit` | Better Auth's counters, per client address and route |
| `twoFactor` | Better Auth: encrypted TOTP secret and hashed recovery codes |
| `folders` | `ownerId`, `familyId`, `parentId`, `ancestorIds[]` (bounded), `name`, `nameKey`, `category`, `position`, `deletedAt`, `trashedWith`. See "The folder tree" |
| `folderTrees` | one per owner: `ownerId`, `version`. Makes changes to one tree run one at a time |
| `documents` | `ownerId`, `familyId`, `folderId`, `title`, `notes`, `tags[]` (bounded), `currentVersionId`, `metadata`, `expiryDate`, `reminderDaysBefore`, `mimeType`, `sizeBytes`, `scanStatus`, `deletedAt`, `trashedWithFolder` |
| `documentVersions` | `documentId`, `ownerId`, `versionNo`, `storageKey`, `originalFilename` (sanitized), `mimeType`, `sizeBytes`, `sha256`, `isCurrent` |
| `auditLogs` | append-only; `userId`, `action`, `targetType`, `targetId`, `ip`, `userAgent`, `meta`, `createdAt` |
| `reminders` | `userId`, `documentId`, `remindAt`, `channel`, `status`, `sentAt` |
| `notifications` | `userId`, `type`, `title`, `body`, `link`, `readAt`, `createdAt` |

Folder category metadata (Vehicle: number, policy; Medical: patient name) is config in `packages/shared`, validated with Zod before it is stored in `documents.metadata`. Only allowlisted fields are stored.

### The folder tree

Folders nest up to `MAX_FOLDER_DEPTH` (10) levels. Code: `apps/api/src/database/folder.schema.ts` and `modules/folders/folders.service.ts`.

- **One record per folder**, with `parentId` and `ancestorIds` (top level first). Never store children inside the parent: that array has no limit, and each small change would rewrite the branch. `ancestorIds` finds a whole branch with one indexed query.
- **Order is stored.** `position` sorts siblings, lowest first. A new folder gets the last position + 1024, so siblings read oldest first. The gap lets drag and drop place a folder between two others by changing one record. Sort by `position`, then `_id`.
- **Names are unique among live siblings**, ignoring case: `nameKey` with a partial unique index where `deletedAt` is null.
- **Every change to the tree runs in a transaction that first increments `folderTrees.version`.** Two changes for one owner then run in turn. Without it, two moves at once could put A inside B and B inside A.
- **Trash works in units.** `trashedWith` is the id of the folder the person deleted. Restore brings back that unit only, so anything deleted earlier stays in trash. A document with `trashedWithFolder: true` comes back with its folder.
- **The documents module joins the same transaction** through the `withDocuments` callback on move, trash, restore and purge.
- Transactions need a replica set. Atlas is one, including the free tier. A plain local `mongod` is not: start it with `--replSet rs0` and run `rs.initiate()` once.

## 4. Conventions

- Every collection has `ownerId`, `familyId` (null in Phase 1), `createdAt`, `updatedAt`. This is what lets family sharing arrive later without a migration.
- Names: collections plural camelCase, fields camelCase. Dates are UTC. References use `ObjectId`.
- Mongoose options: `strict: true`, `timestamps: true`. Use `.lean()` for read paths that do not need document methods.
- Add `schemaVersion` to documents whose shape you expect to change.
- Soft delete uses `deletedAt`. Every normal query filters it out. Trash views filter it in.
- Do not store Aadhaar or PAN numbers. Treat all metadata values as sensitive: never log them, never index them unless a query needs it.

## 5. Indexes

- One index per real query. For compound indexes order fields by Equality, then Sort, then Range.
- Core indexes: `documents { ownerId, folderId }`, `documents { ownerId, expiryDate }`, `auditLogs { userId, createdAt: -1 }`, `reminders { status, remindAt }`, `documentVersions { documentId, versionNo }`.
- Folders: `{ ownerId, deletedAt, parentId, position, _id }` for the tree, `{ ownerId, ancestorIds }` for a branch, `{ ownerId, trashedWith }` for trash, and a partial unique index on `{ ownerId, parentId, nameKey }` for live folders. `test/folders.e2e-spec.ts` proves the unique and ordering rules on a real MongoDB.
- Search: a text index on `title`, `notes`, `tags` (one text index per collection). It matches whole words, so set expectations in the UI.
- Verify important queries with `explain()` before shipping. Remove indexes nothing uses.
- In production, create indexes through migration scripts, not Mongoose `autoIndex`.

## 6. Queries and safety

- Every query includes `ownerId`. Use one helper so the rule cannot be forgotten.
- Never pass user input into a filter object. Validate with Zod and build the filter from named fields. This is the primary defense against NoSQL operator injection.
- Mongoose's `sanitizeFilter` is a second layer only. A recent advisory (CVE-2026-42334) showed a bypass via the `$nor` operator, so never rely on it alone, and keep Mongoose patched.
- Use projections: return only fields the DTO needs.
- Use `$inc` and conditional updates for counters.

## 7. Consistency

- **Replace a document:** insert the new version, flip `isCurrent` on the old one, update the document's `currentVersionId`, adjust `storageUsedBytes`, all in one transaction.
- **Quota:** one atomic update with a condition, such as `storageUsedBytes + size <= storageQuotaBytes`. If it matches nothing, reject the upload.
- **Delete a folder:** soft-delete the folder and its documents together so trash restores everything as a unit.
- **Reminders:** a unique constraint on `{ documentId, remindAt, channel }` prevents duplicates. When `expiryDate` or `reminderDaysBefore` changes, recompute the pending reminder in the same operation.

## 8. Migrations

- Write migration scripts for any change that touches existing data. Make them idempotent and reversible where possible.
- Order: add new fields (backward compatible), deploy code, backfill, then remove old fields in a later release.
- Record the migration in the repo with a short note on rollback.

## 9. Retention, backup, privacy

- Soft-deleted documents are purged after 30 days: remove the storage object first, then the records.
- Account delete and data export must cover every collection that holds the user's data (DPDP awareness).
- Audit logs hold no document contents. Define a retention period.
- Backups: Atlas free-tier clusters may not include automated backups. Check your tier. If absent, schedule an encrypted `mongodump` to storage and test a restore. Storage versioning covers files, not the database.
- If the tier allows, give the application a database user with only the permissions it needs.

## 10. Checklist for a new schema or index

List the queries it serves. Embed or reference decided from them. No unbounded arrays. Owner fields present. Zod type in shared. Indexes justified and checked with `explain()`. Migration written if existing data changes. Tests cover ownership scoping and soft delete.

## References

- MongoDB data modeling best practices and embedding vs references: https://www.mongodb.com/docs/manual/data-modeling/best-practices/
- MongoDB schema design anti-patterns, unbounded arrays: https://www.mongodb.com/docs/manual/data-modeling/design-antipatterns/unbounded-arrays/
- OWASP NoSQL Security, Input Validation, and Injection Prevention cheat sheets: https://cheatsheetseries.owasp.org/
