# Handoff · 2026-12-19

**Phase 2 passed locally with synthetic identities. Stop before Phase 3.** Follow [AGENTS.md](../AGENTS.md) and the [development protocol](DEVELOPMENT.md). No real household data, Google provider, cloud resources or deployment. See the [roadmap](ROADMAP.md) and [backlog](BACKLOG.md).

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

- FH-07 (Tasks) awaits Phase 3 authorization.
- The [local preview](DEVELOPMENT.md) is for synthetic data. Real Google OIDC enrollment and provider smoke testing require separate approval. Confirm who can view and change shared content before real display pairing. Review [security](SECURITY.md) before use outside loopback.
- Full active lists and JSON exports currently fit in memory. Revisit pagination, receipt retention, monitoring and measured production costs before larger datasets or release. Future release recovery includes more than the grocery round-trip. No real-device, backup, production or live OAuth validation has run.
