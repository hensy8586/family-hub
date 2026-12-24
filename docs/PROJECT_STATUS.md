# Handoff · 2026-12-23

**Phase 5 passed locally. Phase 6 awaits authorization.** Phase 4 is recoverable at `cad0eeb`. See the [roadmap](ROADMAP.md) and [backlog](BACKLOG.md).

## Phase 5 evidence

| Criterion | Observed result |
| --- | --- |
| Bilingual collection | Independent sessions exercised recipe creation, search, import, duplication, ordered ingredient and step edits, refresh and removal. Fixtures include tomato and eggs and buttermilk pancakes. |
| Faithful amounts and transfer | Fractions, decimals, ranges and literals passed exact scaling tests. Selected lines retain units and notes. A concurrent replay and a browser retry after a lost response each left one grocery snapshot. Stale or cross-household transfers were rejected. An injected write failure rolled back the whole transfer. |
| Portable recipes and migration | JSON import reproduced the exported recipe fields and order in a separate household. Markdown included instructions and variations. Unsupported formats and malformed fields were rejected. Migration 0007 applied locally and preserved existing list rows in an upgrade test. |
| Full checks | `npm run check` passed lint, strict types, production build, 31 unit, 19 integration and 42 browser tests. Reviewed collection and recipe layouts at representative widths from 320 to 1440 CSS px. Chromium, WebKit and Firefox passed. |

The [Cookbook contract](API_CONTRACTS.md) follows ADR 7. Import creates a separate recipe. JSON is the round-trip format. Unrecognized quantities remain literal. Photos require separate authorization. Cookbook currently loads active recipe aggregates per household. Real-device verification remains in FH-01.

## Phase 4 evidence

| Criterion | Observed result |
| --- | --- |
| Month, week, agenda and Home | Independent browser sessions exercised a multi-day birthday, navigation, the Home date link, and a task completed through its Tasks link. Calendar reflects completion and distinguishes tasks from events. |
| Event lifecycle and integrity | Adult-only guarded writes create, edit and archive events, replace or cancel an occurrence, and split at a selected original slot. Verified household isolation, retry, stale concurrent writes, moved-in exceptions and future exception guards. |
| Date and zone behavior | Date-only and timed ranges passed overlap, leap-date, year-boundary and Chicago clock-change checks. A household zone change shifted timed display while preserving the stored instant, event zone and all-day date. Tasks and Calendar share one task projection. |
| Local verification | Migration 0006 applied locally and preserved Tasks data in a separate upgrade test. `npm run check` passed lint, strict types, production build, 15 unit, 15 integration and 36 browser tests. Reviewed 320–1440 px layouts in Chromium, WebKit and Firefox, including a tablet simulation with selected newer APIs disabled. Physical device validation remains in FH-01. |

The [Calendar contract](API_CONTRACTS.md) follows ADR 6. Repeating spans are limited to 366 days. Active calendar definitions and sparse exceptions are loaded per household. Measure before larger datasets. The household zone is read from existing settings storage.

## Phase 3 evidence

| Exit | Observed result |
| --- | --- |
| One-time and recurring lifecycle | Quick entry, assignment, priority, categories, notes, grouped views, edit, complete, reopen and archive. Independent phone and tablet sessions exercised synchronization. |
| Exceptions and history | Monthly and yearly skips, weekly intervals, Chicago DST and zone fixtures passed. A moved occurrence appears only on its effective date. Skip and restore preserve its key. Series splits preserve earlier activity and guard against concurrent changes and touched future slots. |
| Database and access | Migration 0005 applied locally and preserved pre-existing groceries in an isolated upgrade. Household, revision, display capability and retry tests passed. |
| Full checks | `npm run check` passed lint, build, strict types, 9 unit, 10 integration and 30 Playwright tests. Checked rendered phone, tablet and desktop layouts in Chromium, WebKit and Firefox. The tablet simulation removed selected newer APIs. Physical testing remains open. |

The [task projection](API_CONTRACTS.md) exposes stable occurrence identity and effective dates for Calendar. Schedule edits split a series. Affected future exceptions must be reconciled before the split can proceed. Occurrence overrides cover moving and skipping. Use series details for metadata changes.

## Phase 1 approval condition

The owner accepted the local foundation with iPad mini 4 running iPadOS 15.x as the provisional minimum. **FH-01 remains open for the actual model, OS and physical compatibility.** Obtain model, installed version, latest offered update and browser version later. Use [device checks](TESTING.md) before kitchen sign-off, including real Safari, VoiceOver, long suspension, trusted HTTPS cookies and installed mode. Reassess unsupported hardware before live use.

Local Git checkpoint `6bf26ff` includes the reviewed shell, tools, docs and [early Safari fallbacks](FH-01.md). Its exit review passed lint, build, strict checks and 20 tests including empty and upgrade migrations. WebKit testing used Playwright 1.56.1 due to a protocol error on this Mac with the newer runner. Revisit the pin on a newer host.

## Phase 2 evidence

| Exit | Result |
| --- | --- |
| Independent clients | Alex and Sam added items using separate local profiles. Automated phone and tablet clients resolved a stale draft, moved a line, checked and restored it, and archived a list. Filtering, quick re-entry focus, long or mixed text and edit details were reviewed in the rendered UI. |
| Server policy | Built Worker tests covered anonymous, expired, idle, revoked, inactive and foreign-household access, invalid origin and CSRF, invalid fields, oversized requests, display restrictions and logout. The practice issuer returned 404 in the built Worker. |
| Integrity and recovery | Passed concurrent adds, duplicate and mismatched retry keys, stale list deletion, invalid parent, SQL failure rollback, lost response retry, offline recovery and an archived list during entry. A second synthetic household restored the JSON export including archived records and matched on re-export. |
| Tablet refresh | An independent WebKit profile using dev cookies updated the Home count from 2 to 3 in 30.335 seconds. Cross-profile check, restore and display revocation passed. Simulated visibility and timer tests covered hidden pause and resume. See [local cost measurement](DEPLOYMENT.md). |
| Verification | Clean offline npm install with cached packages, four fresh local migrations and `npm run check` passed. ESLint, strict client and Worker types, production build, 6 unit, 6 integration and 24 Playwright tests. Prettier passed. Chromium, WebKit and Firefox ran the browser suite. Inspected shopping layouts from 320 to 1440 CSS px and accessibility trees. |

## Remaining work

- Start the kitchen and full Home work only after Phase 6 authorization.
- The [local preview](DEVELOPMENT.md) is for synthetic data. Real Google OIDC enrollment and provider smoke testing require separate approval. Confirm who can view and change shared content before real display pairing. Review [security](SECURITY.md) before use outside loopback.
- Full active lists and JSON exports currently fit in memory. Revisit pagination, receipt retention, monitoring and measured production costs before larger datasets or release. Future release recovery includes more than the grocery round-trip. No real-device, backup, production or live OAuth validation has run.
