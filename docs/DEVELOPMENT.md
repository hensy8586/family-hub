# Development guide

## Local setup

Use Node 24 LTS and npm (verified with 24.21.0 and 11.19.0). Start in the project root. Install and run on a trusted machine. Initial downloads need internet. Local operation needs no cloud account, remote bindings or secrets.

```sh
npm ci --ignore-scripts
npm exec -- playwright install chromium firefox webkit
npm run db:migrate:local
npm run check
npm run dev
```

Open the printed 127.0.0.1 URL. The [Worker config](../cloudflare.config.ts) and migration command share a placeholder database ID. Keep `--local`. The cf CLI and Vite plugin share ignored state in `.cloudflare/`. Run migrations again after upgrades. Never point this setup at real data. Use [installed skills](DEVELOPMENT_SKILLS.md) selectively.

`npm run check` runs lint, build, type checks, unit, integration and browser tests in that order. Build first when running checks individually. It generates binding types and the bundle used by integration and preview. E2E starts a dedicated preview on 127.0.0.1:4181 and saves screenshots under ignored `test-results/`. Use `npm run preview` for manual checks after a build.

Playwright 1.56.1 is pinned for WebKit compatibility with the current macOS 14 test host. Keep these test browsers isolated to this local app. Revisit the pin on a supported newer host and rerun the matrix. See [FH-01](FH-01.md) for limits.

| Command | Expected behavior |
| --- | --- |
| `npm run dev` | Start the Vite UI and local Worker with synthetic data |
| `npm run db:migrate:local` | Apply pending migrations only to local D1 |
| `npm run lint` | Check code quality, Hooks and module import restrictions |
| `npm run typecheck` | Strict client, contract and Worker checks |
| `npm run test:unit` | Run Vitest clock and contract tests once |
| `npm run test:integration` | Run local Worker and database tests, including migration fixtures |
| `npm run build` | Generate local types, assets and Worker without publishing |
| `npm run test:e2e` | Exercise the local production build with installed Playwright browsers |

Check ignored secret files and generated artifacts before introducing any values. Use placeholders in examples. Separate synthetic test auth from production entry points. Verify bindings before writes. For local failures check Node engines, lockfile, generated types and migration level before changing dependencies. For a blank tablet compare production syntax, unsupported APIs and CSS in Safari Web Inspector. For an HTML API response inspect Worker-first route matching. For stale data inspect query keys, visibility and session expiry.

## Local grocery walkthrough

Use `npm run dev` at the printed 127.0.0.1 address. Open Groceries as Alex, then a separate browser profile as Sam. A second ordinary tab shares the first profile’s cookie. Create two lists, add several lines with Enter, edit a quantity from both profiles, review a conflicting edit, move the item, check it off and undo. Refresh or wait for a visible poll. Kitchen can add and check, with no edit, removal, notes or export access. Check Home counts, then revoke Kitchen from an adult profile. Use synthetic data only, including downloads.

The demo switcher exists only in Vite development. Production builds have no user enrollment until real identity setup is approved. Playwright routes the production UI’s grocery scenarios to a separate built Worker per test with seeded sessions. Never enable practice login on a live origin. See [privacy](SECURITY.md).

## Change and handoff

Start with [status](PROJECT_STATUS.md), the relevant requirement, ADRs and Git changes. State the slice, risks and acceptance test. Use strict types and small feature modules. Cover behavior through public interfaces. Run affected checks, then the full matrix before release. Update changed references, backlog and status. Report actual evidence and limitations.

Keep main releasable. Prefer small descriptive commits when requested, for example `Preserve a grocery draft after a stale save`. Use a short-lived branch for a risky migration or multi-session experiment when agreed. Review the diff and new files. Associate an approved release with its commit, migration version and deployment ID. No automatic branches, commits, pushes or production deploys.

At milestones, check for duplication, dependency creep, drift and debt. Address underlying causes in scope and record significant follow-ups separately. Keep the project runnable from the lockfile, migrations and documented commands. Review tracked and new files for secrets and generated state, then recommend a coherent Git checkpoint and record its verification. A working tree alone is not a durable Git snapshot.

Use [the index](INDEX.md) to update each source of truth once. Capture open risks, unverified behavior and next actions in the handoff before session changes. Update roadmap exits and backlog statuses when evidence changes. Keep routine fixes lightweight.
