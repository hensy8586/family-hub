# Hosting, cost and recovery plan

Proposed runbook for [ADR 1](adr/0001-topology.md) and [ADR 3](adr/0003-data.md). No accounts, production credentials, subscriptions or resources were configured. Recheck live terms, account usage, checkout requirements and CLI behavior before provisioning. USD estimates as of 2026-12-18.

## Capacity and cost

| Service | Published baseline | Household implication |
| --- | --- | --- |
| [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [limits](https://developers.cloudflare.com/workers/platform/limits/) | Free includes 100,000 requests/day, 10 ms CPU per invocation and 128 MB per isolate. Direct static asset requests are free. Paid starts at $5/month plus applicable usage. | One aggregate read every 30 seconds for 24 hours is 2,880 calls/day. Two phones each active two hours add 480. Allow 640 other calls for about 4,000/day. Avoid routing public assets through the Worker. Measure CPU especially login, recurrence and export. |
| [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [limits](https://developers.cloudflare.com/d1/platform/limits/) | Free includes 5M rows read and 100k written per day, 500 MB per DB, 5 GB total, 50 query calls per invocation. | Budget 100 rows **scanned** per call on average, about 400k/day. At 200 saves × 10 billed rows including index work, about 2k writes/day. Track actual scans and storage. At 1,250 reads per call this workload exhausts the daily read allowance. |
| [R2 Standard](https://developers.cloudflare.com/r2/pricing/) | Monthly free allowance of 10 GB-month, 1M Class A and 10M Class B operations. [Subscription checkout](https://developers.cloudflare.com/r2/get-started/) required. | 1,000 compressed 1 MB images ≈ 1 GB before variants and backups. Usage beyond included amounts can incur charges. Check payment method and announced 2027 pricing changes at enrollment. No R2 until separately approved. |
| [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) | UTC schedules, five triggers per Free account and 10 ms CPU per invocation under Workers limits. | None initially. Expand schedules on demand. An independent backup destination and access policy matter more than scheduling a job in the same account. |

**Expected core hosting $0/month** assuming available Free capacity, standard sign-in, no paid add-ons and a provider hostname. Workers Free includes D1. Confirm account eligibility before setup. Free limits can cause failed requests. Total usage includes other projects, abuse, retries and long-running displays. Review usage weekly initially. Investigate at half of a quota. Never auto-upgrade. Domain registration, independent backup storage, optional media processing, logging beyond allowances and paid plans are excluded. A custom domain may become necessary if chosen auth redirect policies demand it.

### Phase 2 local measurement

One synthetic Home poll for three lists with twenty unchecked items each produced a 242-byte JSON body. Local D1 metadata reported two rows for session resolution and 68 for the counts. At one request every 30 seconds, a continuously visible tablet would make 2,880 scheduled requests and read an estimated 201,600 rows per day for that sample. This excludes focus refreshes, health checks, writes, full list reads and other clients. The browser test observed one summary refresh in a simulated 31 seconds and none while hidden for 61 seconds. Verify real billing and CPU before release.

## Environments and release

1. Develop with local workerd, local D1, synthetic identities and fixtures. Confirm every binding is local. Disable remote previews and provisioning. A production-like test environment, if approved, needs separate resources, callback URLs, secrets and restricted access.
2. Prefer [cf and the Vite plugin](https://developers.cloudflare.com/cf/wrangler/) after verifying local build, type generation and migration support with pinned releases. Choose one deployment configuration. Pin a compatibility date and review changes deliberately. Generate binding types. Verify [API routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/) and SPA deep links in the production build.
3. After approval, provision only named targets and store secrets through protected provider facilities. Check the account, build artifact, bindings, origins, quotas and access controls. Review deployment preview/dry-run effects and disable accidental live connections. Obtain explicit production approval before publishing.
4. Before schema changes stop writes for a consistent backup, note the D1 bookmark and migration version, and rehearse on an isolated copy. Apply ordered, backward-compatible SQL once through one migration ledger. Add columns first, backfill in bounded steps, verify counts and foreign keys, and remove old structure only in a separately approved later release. D1 enforces [foreign keys](https://developers.cloudflare.com/d1/sql-api/foreign-keys/).
5. Deploy matching Worker and assets. Check anonymous denial, two members, cross-device edit, revoked display, missing API path and asset reload. Record release ID and evidence. Roll back code to the previous compatible version on failure. Code rollback leaves D1 and R2 unchanged. Prefer forward fixes if data has advanced.

## Diagnostics

Use request IDs, route templates, status, latency and sanitized error codes. Monitor CPU, D1 rows, quota errors, failed logins, conflict rates and freshness. Check automatic invocation logs and trace attributes for full URLs and identifiers before enabling sampled telemetry. Avoid request bodies, cookies, tokens, raw paths and family data. Start with provider metrics and short retention. No third-party analytics. Treat repeated errors as an incident, display stale state and provide manual retry.

## Export and backup

- **Portability** — Adult-only versioned UTF-8 JSON with household settings, member references, records including archived items, stable IDs, revisions, time zones, exceptions, history and a photo manifest. Exclude credentials, active grants, sessions, temporary operations and secrets. Provide Markdown recipes, CSV lists/tasks with formula-safe cells, and a separate verified media directory. Preserve source quantities and human text. Reserve ICS for later.
- **Recovery** — Propose weekly encrypted off-provider copies and an extra copy before migrations or bulk imports. Keep four weekly and twelve monthly snapshots, keys held separately. An operator records date, schema and checksums. Use a consistent read snapshot or pause writes, capture [D1 SQL](https://developers.cloudflare.com/d1/best-practices/import-export-data/), portable export and immutable objects referenced by the same manifest. Stream/page large exports through authorized tooling. Protect raw dumps like credentials. Verify hashes and failed/missing downloads. A missed backup must be visible.
- **Limits** — [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) offers seven days on Free, 30 on Paid. It restores the database as a whole. R2 objects need their own copy. Use immutable object names, pending metadata, verified upload then publish, and reconcile stranded uploads. Retain archived bytes through backup windows. [Bucket locks](https://developers.cloudflare.com/r2/buckets/bucket-locks/) can protect against deletion but do not supply another copy.
- **Target** — Up to seven days of loss after total provider loss with weekly backups. Aim to restore within a day, unproven until drilled. If unacceptable, increase frequency before live use.

## Restore drill and incident recovery

1. Freeze writes, preserve current state, select a known-good snapshot and identify later edits to reconcile. Prefer restoring individual archived records. Require owner approval for live recovery.
2. Decrypt and verify offline. Restore SQL to an empty isolated database at the matching schema or import versioned JSON in parent-first order into a clean schema. Restore media separately, verifying every digest and object reference. Never experiment on the live database.
3. Revoke all restored sessions, discard pending grants and revalidate membership against today's authorized adults. Apply forward migrations. Check row counts, foreign keys, duplicate occurrences, Chinese text, fractions, attachments, export round-trip and unauthorized denial.
4. For an approved cutover switch validated bindings or use a confirmed Time Travel bookmark under maintenance mode. Invalidate sessions again before reopening. Reconcile newer changes, smoke-test, retain a fallback copy and document actual recovery time and gaps. Rehearse before first release and after material schema/export changes.
