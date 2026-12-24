# Verification strategy

Run the [baseline checks](DEVELOPMENT.md) against synthetic fixtures. Keep the observed results in [project status](PROJECT_STATUS.md). The wider matrix below applies as features land.

## First experiment · FH-01

See the [local proof and remaining device checks](FH-01.md). When available, identify the model, installed OS and newest offered update in Settings → General → About and Software Update. Check [Apple security releases](https://support.apple.com/en-us/100100). Record only model/generation, OS, viewport and results. No serial number or real account needed.

In an isolated local fixture, serve a production-built React route with a second lazy route, bilingual text, an input, a large check target, a date formatted for Chicago and a synthetic round-trip fetch. Compare native CSS with the candidate styling approach. Test a cookie across reload on trusted HTTPS before relying on session persistence. Use no private data, cloud provisioning or public tunnel. Record cold load, errors, input responsiveness, rotation, background/resume, and availability of Intl timezone data, installation and wake lock. An insecure LAN origin cannot validate secure-context features. A dev server pass alone is insufficient.

- If the maintained device runs the default bundle correctly, proceed with that measured baseline.
- If older, compare an explicit JS target, selective tested polyfills and plain CSS. Check third-party syntax and missing APIs such as structuredClone or Array.toSorted. If React or Query is outside its supported range, document the maintenance cost before changing the stack.
- If unsafe or unable to run the core flow, recommend a supported replacement. A reduced display client requires separate scope approval. Record unknown results as open, especially cookie persistence and Google sign-in on personal tablet sessions.

## Grocery coverage

[Worker tests](../tests/integration/worker.test.ts) apply the migrations in isolated Miniflare, seed synthetic memberships and session digests, and call the built Worker. They exercise negative access, duplicate and conflicting writes, composite foreign keys, rollback after an injected database failure and export restoration to a separate test household. The test import is private to the suite.

[Browser tests](../tests/e2e/groceries.spec.ts) use independent contexts and a production build. A Playwright route supplies a synthetic session and forwards real API requests to the isolated Worker. Tests cover a lost response after commit, offline retry, conflicting drafts, list changes and a display poll using a controlled browser clock. They bypass actual login and HTTPS cookie delivery. Real Safari, real identity, guest visibility and prolonged device checks remain open. Keep the separate [development walkthrough](DEVELOPMENT.md) for the practice switcher.

## Tasks coverage

The [date tests](../tests/unit/task-dates.test.ts) exercise interval alignment, invalid dates, leap years and household dates across Chicago DST. [Worker tests](../tests/integration/tasks.test.ts) cover household assignment, simultaneous completion, retry, moves across query windows, exceptions, split races, immutable history and a Phase 2 database upgrade. [Browser tests](../tests/e2e/tasks.spec.ts) exercise two separate session contexts, assignment filtering, history and occurrence edits against the built Worker. The tablet run removes selected newer APIs. Physical-device validation remains in FH-01.

## Calendar coverage

[Temporal tests](../tests/unit/calendar-time.test.ts) cover date-only overlap, year boundaries, leap days, nonexistent times and folds. [Worker tests](../tests/integration/calendar.test.ts) check households, retries, simultaneous edits, occurrence moves and cancellations, series splitting, range consistency, zone changes and a Tasks database upgrade. [Browser tests](../tests/e2e/calendar.spec.ts) exercise month, week, agenda, Home links and the Tasks round-trip in independent sessions. The iPad checks in FH-01 remain open.

## Cookbook coverage

[Amount tests](../tests/unit/recipe-amounts.test.ts) cover rational and range scaling, literal quantities, repeated yield changes, search and readable Markdown. [Worker tests](../tests/integration/recipes.test.ts) cover permissions, revision conflicts, portable round trips, malformed imports, concurrent retries, rollback and migration. [Browser tests](../tests/e2e/cookbook.spec.ts) exercise search and transfer, including a lost response, plus importing, duplicating and reordering a recipe.

## Verification layers

| Layer | Required evidence as modules land |
| --- | --- |
| Vitest pure rules | Validation, exact fractions and free text, series exceptions, monthly 31st and leap days, Chicago 2026-03-08 gap and 2026-11-01 fold, all-day and zone changes, no double counting |
| React Testing Library | Labeled quick entry, keyboard focus, pending/rollback, stale drafts, idle suppression and step retention. Query through accessible names. |
| [Workers integration](https://developers.cloudflare.com/workers/testing/vitest-integration/) | Hono with local D1 and real migrations. Synthetic provider for listed/unlisted identities, bad state, CSRF, expiry/revoke and negative household cases. Assert no side effects for stale writes, duplicate keys, missing parents and failed batches. |
| Playwright | Two isolated adult contexts plus paired tablet. Add, move, check, undo, race edits, lose connectivity, regain focus, revoke display. Verify one recurring completion, moved event, scaled recipe transfer and cooking across rotation. |
| Operational | Migrate empty and previous snapshots, re-import portable exports and restore SQL plus optional objects. Compare data and access policy. Measure production build, Worker CPU, queries and actual rows read. |

## Browser matrix

| Target | Viewports in CSS px | Emphasis |
| --- | --- | --- |
| Phone Chromium and WebKit, real iPhone Safari when available | 320×568, 390×844 | Bottom controls, dynamic keyboard, one-handed shopping, zoom, safe areas |
| Tablet WebKit and Chromium with touch | 768×1024, 1024×768 and measured device dimensions | Dashboard distance, night mode, long lists, rotation, idle and cooking |
| Actual kitchen iPad Safari | Both orientations, browser and Home Screen if available | Required before kitchen sign-off. Memory under prolonged use, sleep, wake lock, session expiry, touch, reload after OS suspension |
| Desktop Chromium, Firefox and WebKit | 1280×800, 1440×900 | Tab order, dialogs, calendar density, recipe editor and 200% zoom |

For each meaningful UI change run the app, use browser tools to exercise the journey and inspect screenshots **and** accessibility trees. Check long Chinese/English content, focus visibility, overflow, console errors, empty/loading/failure and reconnect. Fix defects, capture the same views again and compare. Use synthetic evidence only. Include keyboard and VoiceOver spot checks. [Playwright WebKit](https://playwright.dev/docs/browsers) cannot certify a particular Safari release.

## Release gate

All affected acceptance criteria and automated checks pass on a production build. Review access boundaries, throttling and sanitized logs, exercise cross-device refresh, verify recovery and rollback, and close critical usability defects. Report exact commands, skipped cases, device/OS, viewport and unresolved risks. No older-device compatibility claim or household launch while required real-device checks are missing. Production publication needs separate approval.
