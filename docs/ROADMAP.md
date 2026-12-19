# Roadmap

The sequence validates the riskiest assumptions early. Each phase builds on the preceding exit. Track work in the [backlog](BACKLOG.md) and evidence in [project status](PROJECT_STATUS.md).

| Phase | Milestone | Exit evidence |
| --- | --- | --- |
| 0 | Architecture and product review | Owner approves MVP boundaries and foundational ADRs. Record any conditions. |
| 1 | Device proof, then local foundation | FH-01 documents a viable browser baseline or an agreed fallback. Local shell, navigation, tokens, API, empty/upgrade migrations and test infrastructure pass baseline commands. Local bindings only. |
| 2 | Groceries end to end | Two authorized adults on separate clients can add, move, check and restore. Validate server policy, denied access, conflicts, reconnection, initial export and the tablet's ability to stay current. Real provider setup needs its own approval. |
| 3 | Tasks | One-time and repeating work, assignments, filtering, history and exceptions pass deterministic tests. |
| 4 | Calendar | Month, week and agenda projections agree across DST, task changes and moved occurrences. |
| 5 | Cookbook | Mixed-language recipes, exact scaling, transfer and portable export round-trip. Include photos only if separately authorized. |
| 6 | Kitchen and full Home | Complete paired display, hands-on cooking, night theme and optional installation. Pass real-device checks on the agreed hardware. |
| 7 | Release and recovery | Security, measured costs, compatibility, encrypted backup and restore drill pass. Release only with explicit production approval, then smoke-test and record rollback target. |
| 8 | Reassess after household use | Rank observed friction before selecting further capabilities. |

### Current gate

The owner approved Phase 0 on 2026-12-19. Phase 1 passed the local exit under [ADR 2](adr/0002-browser.md). See [FH-01](FH-01.md) for the remaining hardware checks and [status](PROJECT_STATUS.md) for evidence. Phase 2 authorized after a Phase 1 Git checkpoint. Start with synthetic access-policy tests and bring a narrow dashboard refresh and restricted-session test into the grocery slice.
