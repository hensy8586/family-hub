# API conventions

One same-origin JSON API under `/api`. The public readiness check is the local `GET /api/health` probe. It checks the D1 schema without returning records. Expect 200 with `{"status":"ready"}`, a sanitized 503 on failure or JSON 404 for unknown API routes. All use `no-store`. See [schemas](../src/contracts/health.ts) and [ADR 4](adr/0004-contracts.md). See [session](../src/contracts/session.ts) and [grocery](../src/contracts/groceries.ts) schemas for implemented payloads. The table includes future operations. Keep changes additive and version breaking public contracts before external use.

## Phase 2 endpoints

- GET `/api/auth/status` returns the current session or null when no cookie is present. GET `/api/auth/session` requires a valid session. POST `logout` and `revoke-displays` under the same prefix invalidate access. The latter requires an adult. The practice issuer is dev-only.
- GET `/api/groceries` returns a consistent active snapshot. GET `/api/groceries/summary` returns list IDs, names and remaining counts. GET `/api/groceries/export` is adult-only UTF-8 JSON in `family-hub/groceries/v1` format including archived lists and items. These small-household reads currently return the full result. Measure and introduce pagination before large datasets.
- POST `/api/groceries/lists` or `/api/groceries/items` to create. PATCH or DELETE the corresponding `/:id` to update or archive. Limit JSON inputs to 16 KiB. Writes return ID, version, replay flag and ETag. Refetch for canonical state. Versioned receipts use a 24-hour retry window. A key reused after expiry is rejected. Retention cleanup is deferred.
- Session-scoped queries keep drafts in memory. Only list ID and status go into the address bar. Keep free-text search and categories local.

## Tasks endpoints

- GET `/api/tasks?from=YYYY-MM-DD&to=YYYY-MM-DD` projects a half-open range of up to 42 household dates plus undated tasks. The default starts 14 days before today. Use `task.id` and `slot` together for identity and `date` for the effective due date. Calendar can use dated, non-skipped rows from this projection. `GET /api/tasks/summary` counts today's open work and undated tasks.
- POST `/api/tasks/changes` accepts a [typed command](../src/contracts/tasks.ts) to create, edit, archive, split or change an occurrence. Use a retry key for every command and `If-Match` for an existing task version. Occurrence commands also carry the instance revision. A split bounds the old series and returns the new series ID. A stale revision returns 412. Touched future slots block a split with 409.
- GET `/api/tasks/history?before=<sequence>` pages adult-only activity with snapshots of title, due date and actor. Practice displays can read tasks with notes omitted and complete open occurrences.

## Calendar endpoints

- GET `/api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD` returns events that overlap a half-open range of up to 42 household dates. Dated tasks come from the Tasks projection and carry their task ID, original slot, effective due date and completion state. Calendar links to Tasks for task changes. GET `/api/calendar/upcoming` returns up to four important dates in the next 28 household days from the same event projection.
- POST `/api/calendar/changes` accepts [event commands](../src/contracts/calendar.ts) for create, edit, archive, split and occurrence replacement or cancellation. All writes require an adult and a retry key. Use `If-Match` for event versions and include the exception revision when changing a slot. A split preserves earlier slots and rejects changes that would strand future exceptions.
- All-day spans store date-only endpoints with an exclusive end. The editor asks for the last displayed day. Timed spans retain absolute UTC endpoints, the named event zone and local inputs. A recurring appointment uses a local start and the elapsed duration of its first appointment. The first appointment must be valid. Later starts in DST gaps are skipped and folds use the earlier instant. One-time edits ask for a fold choice.

## Cookbook endpoints

- GET `/api/recipes` lists active household recipes with their revisions. Authenticated displays can read recipes. Changes, transfer and export require an adult.
- POST `/api/recipes/changes` accepts [validated commands](../src/contracts/recipes.ts) for create, edit, favorite, duplicate, archive, import and transfer. Keep the same retry key after a lost response. Existing recipes require `If-Match`. The body limit is 1 MiB. Transfer sends the destination ID, serving count and selected ingredient IDs. The Worker recomputes quantities from the guarded recipe and appends the entire group atomically.
- GET `/api/recipes/:id/export/json` returns one UTF-8 document with `format: "family-hub/recipe-v1"` and a `recipe` object. Import validates the same format and creates a separate recipe with a new ID. Identical titles are allowed. The same retry key cannot import twice. GET `/api/recipes/:id/export/markdown` provides a readable download. JSON is the round-trip format.

## Boundary map

| Group | Representative operations | Owner rules |
| --- | --- | --- |
| `/auth` | Login start/callback, session, logout, display pairing and revocation | [Policy](SECURITY.md) applies before protected handlers. Only login and constrained pending-device exchange can start anonymously. |
| `/household`, `/settings` | Read members, change zone, set preferences, request household export | Only personal sessions can administer devices, change shared settings or export. |
| `/groceries` | POST lists, GET list with items, POST items, PATCH or DELETE item | Check off with an explicit boolean. Move by changing list ID in one operation. Archive on delete. |
| `/tasks` | Task CRUD, PUT occurrence state, GET action history | Require explicit edit scope. Validate original key, series and instance versions. |
| `/calendar` | Event CRUD, exception changes, GET agenda with from/to dates | Validate half-open range, cap at 42 days per page. Include typed task references and continuation metadata. |
| `/recipes` | Recipe CRUD, search, POST selection to grocery list, conditional private photo GET | Verify recipe revision, target list and selected IDs. Prevent partial copies. |
| `/dashboard` | GET today's combined projection and freshness timestamp | Bounded next items plus links to complete lists. No mutation ownership. |

Validate paths, query strings, content type, sizes and strict body schemas. Reject unknown writable fields. Derive actor, capabilities and household exclusively from session. Serialize allowlisted response fields. Parameterize values and map allowed sort names to fixed SQL. GETs are safe. Successful reads/updates return 200, creates 201 with ID and version, removals 204. Paginate with stable sort and ID tie-break. Private responses use `Cache-Control: private, no-store`.

## Example save and failure

```http
PATCH /api/groceries/items/i7
Content-Type: application/json
If-Match: "4"
Idempotency-Key: example-operation-42
X-CSRF-Token: <session-bound value>

{"checked":true}
```

On success return the item ID with version 5 and `ETag: "5"`. A second phone editing revision 4 receives 412 after scope checks.

```json
{"error":{"code":"stale_version","message":"This item changed. Review the latest version.","requestId":"r8"}}
```

Other outcomes include 400 malformed, 401 expired, 403 forbidden capability or CSRF, 404 absent or outside household, 409 reused key with different payload or ambiguous series edit, 413 oversized, 422 invalid fields, 428 missing precondition, 429 rate limit and 503 temporary failure. Include safe field codes where useful. Never echo raw bodies, SQL or provider errors.

## Concurrency and synchronization

1. Partition query keys by session scope, module, resource and filters. Keep drafts independent. For safe one-tap writes cancel stale reads, snapshot the row, mark pending and serialize same-row saves. Use server confirmation for destructive or multi-record edits.
2. Require a fresh operation ID per intent and `If-Match` on existing resources. For multi-root writes include other expected versions in the body. Validate capability and active parents. Update by household, ID and version with an atomic increment. A new instance uses a unique key and insert-if-absent. Zero matches require a scoped reread.
3. Multi-statement writes must protect **every** side effect. In a D1 batch insert a unique operation receipt conditionally on all guards, gate each subsequent write on that fresh receipt (including a server-generated attempt ID), and require failures to roll back. Existing receipts never authorize a second execution. On replay verify the same actor, current permission and fingerprint, then return prior result IDs and refetch. A zero-row SQL update alone does not abort a batch. Prove these paths in local D1 before reuse.
4. Reconcile success, invalidate source/destination, calendar or dashboard as affected. On 412 preserve the draft, show latest and offer reapply against a fresh version or discard. On failure revert only that pending change. On ambiguous timeout refetch and retry with the same key within the window. After expiry require reconciliation before a new intent.
5. Poll the visible projection about every 30 seconds, deduplicate requests, pause hidden tabs, back off on errors and refresh on focus, reconnect and page restoration. Mark stale and last successful sync. Offline edits cannot report success. On expiry or revocation blank protected views and clear caches. See [testing](TESTING.md).

Future machine clients require separate scoped credentials, consent and audit decisions. Reuse authorized use cases through a new adapter. No machine tokens, MCP service or external integration in this release.
