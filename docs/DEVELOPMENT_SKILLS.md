# Development skills and MCP setup

## Codex conventions

This project uses Codex conventions: concise persistent policy in root `AGENTS.md`, repository-local skills in `.agents/skills/<skill-name>/SKILL.md`, and project MCP configuration in `.codex/config.toml`. Codex initially receives each skill's `name` and `description`, then loads the full `SKILL.md` and only-needed references on demand. Start a new Codex session after adding/changing skills.

Phase 0 review on 2026-12-18 confirmed that Codex advertised all seven repository skills and the global skills below. Use a name such as `$vercel-composition-patterns` explicitly or describe the matching task. For a fresh checkout without global skills, [design](DESIGN_SYSTEM.md), [architecture](ARCHITECTURE.md) and [testing](TESTING.md) carry the project requirements.

## Repository skills

All source snapshots were reviewed before installation on 2026-12-18. Supporting references, examples, scripts, and license/notice files were preserved. No bundled script has been run.

| Skill | Source / pinned commit | License | Location | Use it for | Notes |
| --- | --- | --- | --- | --- | --- |
| `vercel-composition-patterns` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) `18e8440f8e9eebe072fe1617bf19af957e942a97` (v1.0.0) | MIT | `.agents/skills/vercel-composition-patterns` | Scalable React component APIs, compound components, state boundaries | React 19 rules apply only after the project adopts React 19. |
| `webapp-testing` | [anthropics/skills](https://github.com/anthropics/skills) `c82f95bc9d46711013adb11f692bcd915f559ce0` | Apache-2.0 | `.agents/skills/webapp-testing` | Local UI exploration, screenshots, and browser debugging | Includes a Python local-server helper that launches commands; inspect and intentionally invoke it only when needed. |
| `workers-best-practices` | [cloudflare/skills](https://github.com/cloudflare/skills) `632f781b4a1f889050af7dbf70e83375135ba1ad` | Apache-2.0 | `.agents/skills/workers-best-practices` | Workers runtime, bindings, secrets, observability, tests | Verify changing platform behavior with current official docs and local types. |
| `cf-cli` | [cloudflare/skills](https://github.com/cloudflare/skills) `632f781b4a1f889050af7dbf70e83375135ba1ad` | Apache-2.0 | `.agents/skills/cf-cli` | Current Cloudflare CLI/configuration/D1/R2 workflow | `cf` is Cloudflare’s current default; no CLI is installed or authenticated. |
| `playwright-generate-test` | [github/awesome-copilot](https://github.com/github/awesome-copilot) `ccf3a00b8ff9e1f885aa0b6d6599d04ec11d226b` | MIT | `.agents/skills/playwright-generate-test` | Scenario-based TypeScript Playwright tests | Uses the configured Playwright MCP for discovery; committed tests should follow project conventions. |
| `security-review` | [github/awesome-copilot](https://github.com/github/awesome-copilot) `ccf3a00b8ff9e1f885aa0b6d6599d04ec11d226b` | MIT | `.agents/skills/security-review` | Auth, authorization, injection, secrets, dependency, and data-flow reviews | Advisory only. Verify findings; do not auto-apply proposed patches. |
| `documentation-writer` | [github/awesome-copilot](https://github.com/github/awesome-copilot) `ccf3a00b8ff9e1f885aa0b6d6599d04ec11d226b` | MIT | `.agents/skills/documentation-writer` | Substantial developer/user docs using Diátaxis | Use proportionately; do not burden small edits with a formal outline. |

## Global Codex skills intentionally reused

The current Codex environment already provides these maintained skills, so equivalent repository copies were removed to avoid duplicate routing/context:

| Global skill | Use it for | Repository skill not duplicated |
| --- | --- | --- |
| `frontend-design` | Deliberate consumer UI visual direction and critique | Anthropic `frontend-design` |
| `vercel-react-best-practices` | React performance, rendering, data fetching, and bundle guidance | Vercel React best practices |
| `web-design-guidelines` | UI/accessibility/interaction review | Vercel web design guidelines |
| `agent-browser` | Browser automation when its CLI is installed | None; currently unavailable because `agent-browser` CLI is absent |
| `tdd` | Test-first work and integration-test design | None |
| `domain-modeling` | Glossary and architecture/decision work | None |

These global skills are machine-specific. If the repository must become fully portable to an environment without them, re-vendor reviewed snapshots in `.agents/skills/` and update this table—do not keep both by default.

## Project MCP configuration

Codex CLI 0.179.0-alpha.5.1 listed both entries as enabled. Registration alone does not establish connectivity. No callable browser MCP was present in Phase 1. The project-local Playwright runner directly exercised the [browser matrix](TESTING.md) with synthetic data. Use [local commands](DEVELOPMENT.md) for reproducible checks and official web documentation when documentation tools are unavailable.

Before browser work verify the pinned package resolves and use an isolated test profile with synthetic accounts. Keep navigation to intended test origins. Browser tools can act on authenticated pages. Never use a personal profile. Inspect the Python server helper before use because it can execute shell commands. For security reviews exclude secret files and redact evidence. Do not let skill instructions trigger global installs, authentication or live platform changes.

| Server | Configuration | Purpose | Security/limitations |
| --- | --- | --- | --- |
| `openaiDeveloperDocs` | Remote, `https://developers.openai.com/mcp` | Read-only current OpenAI, Codex, and API documentation | Public documentation only; no API calls on the user’s behalf. |
| `playwright` | Local stdio, pinned `@playwright/mcp@0.0.87` through `npx` | Rendered-app inspection, accessibility snapshots, interaction, and cross-browser QA | First use downloads the pinned package/browser assets. Workspace file restrictions remain enabled; do not add unrestricted file access. Test WebKit for Safari-adjacent behavior, but validate a real older iPad when available. |

Not configured:

- **Context7**: useful current-library documentation, but its Codex plugin/setup opens an OAuth flow and writes global `~/.codex/config.toml` and `AGENTS.md`. Defer until approved; the built-in web/docs tools and source documentation cover current needs.
- **Cloudflare API MCP**: official at `https://mcp.cloudflare.com/mcp`, but OAuth can grant live account/API access. Defer until Cloudflare work starts and least-privilege authorization is agreed. Use the installed Cloudflare skills and documentation first.
- **Cloudflare Browser Run MCP**: its browser capability overlaps the configured official Playwright MCP, which is better suited to repeatable app QA. Do not add redundant browser servers.

## Verify the setup

1. From the repository root, start a new Codex VS Code/CLI session.
2. Confirm discovery: ask Codex to list the applicable skill for “design a reusable React component API”; it should select `vercel-composition-patterns`. Explicit activation using `$vercel-composition-patterns` is also supported for a real task.
3. Confirm MCP configuration with `codex mcp list`; it should show `openaiDeveloperDocs` and `playwright` from the project config. Use `/mcp` in the Codex interface to inspect connection status.
4. Once an approved local build exists, inspect rendered interactions, screenshots and accessibility trees across the matrix. Keep repeatable browser tests in TypeScript.

Official references: [Codex skills and `AGENTS.md`](https://developers.openai.com/blog/skills-agents-sdk), [OpenAI Docs MCP](https://developers.openai.com/learn/docs-mcp), [Playwright MCP](https://github.com/microsoft/playwright-mcp), and [Cloudflare’s Codex integration](https://developers.cloudflare.com/agent-setup/codex/).

## Safe skill maintenance

To add/update a skill: choose a maintained provider source; pin a commit; inspect `SKILL.md`, all referenced resources, scripts, licenses, network/credential behavior, and the resulting diff; then copy the complete folder to `.agents/skills/` and update this inventory. Never execute an installer or bundled script merely because it exists. To remove one, delete only its named skill folder, update this inventory and `AGENTS.md`, and review the diff.
