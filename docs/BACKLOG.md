# Development backlog

P0 blocks safe progress or release. P1 is required household functionality. P2 is conditional or later. Ready means dependencies are satisfied, subject to the documented approval gate. Use stable IDs and update status and evidence when work changes.

| ID | Priority / status | Depends on | Deliverable and acceptance | Trace |
| --- | --- | --- | --- | --- |
| FH-00 | P0 · Approved | — | Owner reviews foundational decisions and release scope. Capture approval, amendments or outstanding conditions. | [ADRs](adr/README.md), [spec](PRODUCT_SPEC.md) |
| FH-01 | P0 · Physical check open | 00 | [Browser decision](FH-01.md) and production checks complete. Verify actual model, iPadOS and behavior against the provisional iPad mini 4 / 15.x target before FH-11 sign-off. | P3, ADR 2 |
| FH-02 | P0 · Done | 01 | Pin compatible local tooling. Build one shell and Worker with synthetic request, isolated D1 migrations, import restrictions and baseline commands. Prove API errors cannot become HTML. | P5, ADR 1/3 |
| FH-03 | P1 · Done | 02 | Establish tokens, accessible primitives, five destinations and responsive shell. Review rendered phone, tablet and desktop states. | P3, ADR 2 |
| FH-04 | P0 · Local pass, Google pending | 02, 03 | Verify allowlist, session checks, CSRF and revocation with synthetic identities. Exercise restricted device permissions. Obtain separate Google setup permission for real sign-in smoke test. | P1, ADR 5 |
| FH-05 | P0 · Local pass | 03, 04 | Implement list and item flow from quick entry to archive. Verify one-tap check and restore, filtering, moves, foreign IDs and stale list removal. | G1–G2 |
| FH-06 | P0 · Local pass | 05 | Two clients exercise optimistic updates, replay, 412 draft retention, resume and restricted summary. Measure polling cost. Round-trip a grocery export. | G3, P2/P4, ADR 4 |
| FH-07 | P1 · Local pass | 06 | Task lifecycle, household assignment, exceptions, action history and date-range projection verified. Calendar consumes the projection in FH-08. | T1–T3, ADR 6 |
| FH-08 | P1 · Local pass | 07 | Month, week, agenda, important dates and Tasks integration verified. Covered household zone changes, DST and occurrence exceptions. | C1–C3 |
| FH-09 | P1 · Local pass | 06 | Verified bilingual recipe workflows, exact scaling, atomic grocery transfer, JSON round trip and readable Markdown export. | R1–R2, ADR 7 |
| FH-10 | P2 · Deferred | 09, R2 approval | Verify private photo upload, validation, archive, backup, recovery and access denial. | R4 |
| FH-11 | P1 · Awaiting Phase 6 | 08, 09 | Complete Home, pairing controls, cooking and optional installation. Verify prolonged actual-device use, night theme, idle guards and remote revoke. | H1–H2, R3 |
| FH-12 | P0 · Planned | 11, 10 if enabled | Rehearse migration, restore and rollback. Review threats, costs and full matrix with evidence. | P1–P5 |
| FH-13 | P0 · Blocked | 12, production approval | Publish reviewed artifact to confirmed target, verify release smoke tests and record rollback reference. | [Operations](DEPLOYMENT.md) |

Dependencies use numeric suffixes. FH-09 is technically independent of calendar work. Follow [phase order](ROADMAP.md) unless household priorities change.
