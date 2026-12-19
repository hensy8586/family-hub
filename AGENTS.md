# Family Hub

Private household app for everyday use on phones, computers and a mounted older iPad mini. Protect family data and keep operations simple.

## Start here

- At session start read [status](docs/PROJECT_STATUS.md) and inspect `git status --short --branch`. Preserve existing work. Use the [index](docs/INDEX.md) to find only relevant requirements, ADRs, source and tests.
- Respect the current phase gate. Follow accepted decisions, flag conflicts and propose a superseding ADR for durable changes. Preserve accepted rationale.
- For meaningful tasks define scope, affected modules, risk and acceptance checks. Work in runnable, testable vertical slices. Inspect existing patterns, reuse utilities and components, fix causes and avoid speculative abstractions or dependencies. Routine reversible choices within approved boundaries are delegated.

## Work safely

- Keep strict TypeScript, explicit interfaces, runtime validation, parameterized SQL and useful errors. Separate UI, contracts, business rules and storage. Keep server state out of local drafts. Avoid unsafe casts, speculative dependencies and unrelated refactors.
- Enforce server-side household and capability checks on all private operations. Use synthetic fixtures. Keep secrets, personal data and tokens out of Git, logs, external tools and screenshots.
- Decide routine choices independently. Ask with a recommendation and trade-offs for material changes to architecture, scope, security, cost, data integrity or production infrastructure. Preserve approval gates for external actions. Never push or perform destructive Git operations without approval. No automatic commits or branches.

## Skills and verification

- Load only relevant `SKILL.md` files and needed references. See [inventory](docs/DEVELOPMENT_SKILLS.md) for optional global skills and MCP limitations. Review scripts before execution. Skill examples never authorize remote actions.
- For UI use `$frontend-design`, `$vercel-react-best-practices`, `$vercel-composition-patterns` or `$web-design-guidelines` as appropriate. Follow the [design system](docs/DESIGN_SYSTEM.md). Inspect rendered mobile, tablet and desktop interactions with Playwright, refine and recheck. Target iPad mini 4 on iPadOS 15.x provisionally. Prefer progressive enhancement, include WebKit and report real iPad coverage separately.
- Use `$playwright-generate-test` for scenario tests, `$webapp-testing` for intentional Python exploration, `$workers-best-practices` and `$cf-cli` for platform work, `$security-review` for sensitive changes, `$domain-modeling` for terminology and ADRs, and `$documentation-writer` for major guides when available.
- Follow [development](docs/DEVELOPMENT.md) and [testing](docs/TESTING.md). Run relevant lint, type checks, tests and builds. Verify behavior and claim only observed results. Update affected docs, backlog and status with evidence. Resolve disagreements between docs and code explicitly. Mark complete only after acceptance, security, accessibility and relevant verification pass.

## Checkpoints

Keep the app runnable. Record outstanding issues, decisions and evidence in status for the next session. Update the roadmap at milestones. Recommend recoverable Git checkpoints. Scale docs to impact. Report changes, rationale, checks, limitations, docs and next action concisely. See the [workflow](docs/DEVELOPMENT.md).
