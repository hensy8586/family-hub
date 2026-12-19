# Handoff · 2026-12-19

**Phase 1 conditionally approved. Phase 2 authorized after a local Git checkpoint.** The owner approved the [roadmap](ROADMAP.md) and authorized Phase 1 under the [seven foundational ADRs](adr/README.md). Follow [AGENTS.md](../AGENTS.md) and the [development protocol](DEVELOPMENT.md). No real authentication, household features, remote resources or release.

## Phase 1 exit evidence

| Criterion | Observed result |
| --- | --- |
| Browser decision before dependencies | [FH-01](FH-01.md) passed in isolation. Safari 15 syntax target, 15.x provisional runtime with inline dialog fallback, native CSS, modern supported hardware fallback. Physical device still unknown. |
| Responsive shell, navigation and tokens | Home and four intentional preview routes, local illustrations, light/night themes and Chicago clock. Reviewed screenshots and accessibility trees. Fixed phone footer spacing, text wrapping and greeting overlap. |
| API foundation | Local dev smoke and built preview connected to Hono and D1. Health returns ready with no household data. Missing API routes return JSON 404 even for document requests. An outdated schema returns sanitized 503. |
| Local migrations | Applied 0001 and 0002 to fresh local D1. Repeating the command returned no pending work. Isolated upgrade preserved a bilingual row and version, applied Chicago default and verified schema constraints. |
| Toolchain and local isolation | Clean temporary copy installed from the lockfile with cached npm packages and lifecycle scripts disabled. Local CLI, Vite dev, build and preview worked with a placeholder D1 ID. No cloud setup, account or credentials required. |
| Baseline checks | `npm run check` passed lint, build, both strict TypeScript checks, 6 Vitest unit cases, 2 Miniflare integration cases and 12 Playwright cases. Gzip sizes reported by Vite were 118.64 kB client JS, 2.51 kB CSS and 47.39 kB Worker JS. |

Chromium and WebKit exercised 320×568, 390×844, 768×1024, 1024×768, 1280×800 and 1440×900. Firefox covered both desktop sizes. Checks included touch, 44 px targets, deep reload, route focus, keyboard skip, failure/retry, dialog dismissal and API routing. The portrait tablet run removed selected newer JS APIs. A separate 320 px test at 200% root text size passed on all three engines. Playwright 1.56.1 is a local test-only pin due to a newer runner's WebKit protocol error on macOS 14. Reassess on a newer host.

## Outstanding gates

- Provisional minimum is iPad mini 4 on iPadOS 15.x. Physical compatibility is unverified. Later collect generation, iPadOS version, latest offered update and browser version. No physical Safari, VoiceOver, long suspension, installed mode or trusted-HTTPS session verification. Complete [device checks](TESTING.md) before kitchen sign-off. If unsupported, use a supported device or request a separate scope decision.
- Recommend a reviewed Git checkpoint of planning, tooling, foundation and tests. Work is uncommitted. Preserve pre-existing files and exclude generated state.
- After the checkpoint, start [FH-04](BACKLOG.md) with synthetic identities. Confirm shared-display visibility and capabilities before enabling them. Google setup, R2, production infrastructure, paid actions and release each retain their own gates.
