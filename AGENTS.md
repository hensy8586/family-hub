# Family Hub

Private household app for everyday use on phones, computers and a mounted older iPad mini. Protect family data and keep operations simple.

## Start here

- At session start read [status](docs/PROJECT_STATUS.md) and inspect `git status --short --branch`. Preserve existing work. Use the [index](docs/INDEX.md) to find the few docs and ADRs that apply. Inspect affected modules, their callers and tests. Broaden the search when evidence points to a wider impact.
- Respect the current phase gate and reuse accepted decisions. Reopen a decision when a requirement, constraint or finding materially changes its basis. Propose a superseding ADR for durable changes.
- Work in small, runnable slices with explicit acceptance criteria. Reuse established patterns, fix causes and avoid speculative abstractions, dependencies and refactoring. Use an efficient coding model with moderate reasoning for routine work. See the [development workflow](docs/DEVELOPMENT.md) for scoping and when to flag work that could benefit from stronger reasoning.

## Work safely

- Keep strict TypeScript, explicit interfaces, runtime validation, parameterized SQL and useful errors. Separate UI, contracts, business rules and storage. Keep server state out of local drafts. Avoid unsafe casts.
- Enforce server-side household and capability checks on all private operations. Use synthetic fixtures. Keep secrets, personal data and tokens out of Git, logs, external tools and screenshots.
- Decide routine choices independently. Ask with a recommendation and trade-offs for material changes to architecture, scope, security, cost, data integrity or production infrastructure. Preserve approval gates for external actions. Never push or perform destructive Git operations without approval. No automatic commits or branches.

## Skills and verification

- Load only relevant `SKILL.md` files and needed references. See [inventory](docs/DEVELOPMENT_SKILLS.md) for optional global skills and MCP limitations. Review scripts before execution. Skill examples never authorize remote actions.
- For UI use `$frontend-design`, `$vercel-react-best-practices`, `$vercel-composition-patterns` or `$web-design-guidelines` as appropriate. Follow the [design system](docs/DESIGN_SYSTEM.md). Inspect rendered mobile, tablet and desktop interactions with Playwright, refine and recheck. Target iPad mini 4 on iPadOS 15.x provisionally. Prefer progressive enhancement, include WebKit and report real iPad coverage separately.
- Use `$playwright-generate-test` for scenario tests, `$webapp-testing` for intentional Python exploration, `$workers-best-practices` and `$cf-cli` for platform work, `$security-review` for sensitive changes, `$domain-modeling` for terminology and ADRs, and `$documentation-writer` for major guides when available.
- Run targeted checks during development and comprehensive checks at meaningful checkpoints. Follow the [test plan](docs/TESTING.md). Verify actual behavior and report observed results. Protect correctness, security, maintainability, data integrity and necessary test coverage when reducing time or token use.

## Checkpoints

Work directly by default. Delegate or seek an independent review when it adds distinct value. Keep the app runnable and the [handoff](docs/PROJECT_STATUS.md) current. Report changes, verification, material limitations and next action concisely. Link to existing rationale and evidence.
