# Architecture decisions

Owner approved the roadmap and authorized Phase 1 under these foundational decisions on 2026-12-19. Accepted as the design direction, with modern browser fallback per ADR 2. Physical display access, provider setup, paid media and production actions retain their separate review gates. See [architecture](../ARCHITECTURE.md).

| Record | Status |
| --- | --- |
| [0001 · One Worker and a modular monolith](0001-topology.md) | Accepted |
| [0002 · Choose browser support from the kitchen device](0002-browser.md) | Accepted |
| [0003 · D1 with explicit SQL and portable recovery](0003-data.md) | Accepted |
| [0004 · Typed REST, guarded writes and visible polling](0004-contracts.md) | Accepted |
| [0005 · Personal Google sign-in and paired display sessions](0005-identity.md) | Accepted |
| [0006 · Anchor recurrence in local calendar time](0006-time.md) | Accepted |
| [0007 · Preserve recipe quantities and private media](0007-recipes.md) | Accepted |

Use the [template](0000-adr-template.md) and the next unused number for durable choices with real alternatives. Record evidence, assumptions and owner approval date. Only explicit approval or documented delegation allows Accepted. Retain accepted rationale. For material changes link old and new decisions in both directions and mark Superseded when replaced or Deprecated when retired. Keep this index, the current architecture and handoff aligned.
