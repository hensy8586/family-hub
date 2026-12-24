# Family Hub architecture

**Phase 5.** Groceries, Tasks, Calendar and Cookbook share session controls, a Hono Worker and D1. Calendar projects dated work from Tasks. Cookbook copies selected ingredients into Groceries through an atomic transfer. The diagrams show the target system. Cooking mode, Google sign-in, display pairing and deployment remain future work. See the [decision index](adr/README.md).

## System context and deployment

```mermaid
flowchart LR
  A[Two adults on phones and computers] -->|HTTPS| O[Family Hub origin]
  K[Shared kitchen iPad] -->|HTTPS| O
  O --> S[Workers Static Assets · public shell]
  O -->|/api paths first| W[One Worker · Hono]
  A <-->|Sign in| G[Google identity]
  W <-->|Code exchange and verification| G
  W -->|Binding| D[(Private D1)]
  W -.->|Optional binding| R[(Private R2)]
  W -->|Authorized export| A
```

One release serves Vite's versioned assets and a same-origin JSON API. Serve a generic shell for application navigations. Explicitly route `/api` and `/api/*` through the Worker including auth callbacks, media and missing endpoints. A direct navigation to a private route must never fall through to an asset. No secrets or household data in static files. Keep the default database primary and local bindings during development. See [ADR 1](adr/0001-topology.md) and [operations](DEPLOYMENT.md).

## Components and dependencies

```mermaid
flowchart TB
  Views[Route views and shared controls] --> Hooks[Feature hooks and Query cache]
  Hooks --> Client[HTTP client]
  Client --> Schemas[Wire schemas]
  Client -->|HTTPS JSON| Routes[Hono routes and policy middleware]
  Routes --> Schemas
  Routes --> Services[Module use cases]
  Services --> Rules[Pure rules for schedules and quantities]
  Services --> Ports[Module repository interfaces]
  SQL[D1 adapters] --> Ports
  Media[Optional R2 adapter] --> Ports
  Entry[Worker entry] --> Routes
  Entry --> SQL
  Entry --> Media
```

Arrows represent use, including adapters implementing interfaces. The Worker entry injects per-request scope and bindings. Keep platform types out of the browser and business rules. Use functions and small typed dependencies where a single adapter suffices. Avoid global request state. Enforce restricted imports with lint once paths exist.

| Owner | Public behavior inside the Worker | Consumers |
| --- | --- | --- |
| Identity and household | Resolve principal, enforce membership/capability, manage device sessions, zone and preferences | All use cases |
| Groceries | Own lists and items, validate destinations, accept a batch of proposed lines | Shopping, dashboard, recipe transfer |
| Tasks | Own assignments, schedules, occurrence history and due-range query | Calendar and dashboard |
| Calendar | Own events and exceptions, combine visible events with due tasks using typed references | Schedule views and dashboard |
| Recipes | Own content, yield math and photo metadata. Produce selected lines from an authorized revision | Cookbook and transfer |
| Dashboard | Compose a bounded read model, link to source IDs. Count overdue tasks separately from the schedule | Home and kitchen |
| Settings and export | Delegate changes and snapshot assembly to owners. Never expose session records | Adults |

**Three paths to trace**

1. Google redirects the personal browser back to the Worker. The Worker verifies the login, resolves membership, sets a session cookie and returns to a clean path. The kitchen pairs through an adult device. See [security](SECURITY.md).
2. A shopper checks milk. Query marks it pending. The API validates and writes under the member's household and version. The client reconciles the returned revision and refreshes affected summaries. Other screens poll only their visible projection. See [contracts](API_CONTRACTS.md).
3. Recipe transfer asks Recipes for a scaled selection and Groceries to create independent lines under one operation ID. Calendar instead reads task occurrences directly. The former captures a shopping decision, the latter tracks a live obligation.

## Single npm project and growth path

```text
src/
  web/
    app/                 router, providers, session boundary
    ui/                  tokens, primitives, accessibility
    features/<module>/   screens, forms, hooks, client calls
  contracts/<module>/    Zod requests, responses, error codes
  worker/
    index.ts             composition root
    http/                session, CSRF, validation, error mapping
    modules/<module>/    routes, use cases, rules, persistence adapters
    integrations/        dashboard, transfer, export orchestration
migrations/              ordered, reviewed SQLite SQL
tests/                   integration, e2e, synthetic fixtures
```

Add feature directories when needed. Keep tests under `tests/{unit,integration,e2e}`. ESLint restricts UI, Worker and contract imports. Keep contracts platform-neutral. No cross-feature imports of internal storage or UI state. Load substantial feature routes on demand. Build browser and Worker together for one release.

## Dependency decisions by adoption point

The [manifest](../package.json) and [lockfile](../package-lock.json) pin the installed subset. The [browser experiment](FH-01.md) led to native CSS and a conservative build target. The local Cloudflare Vite plugin and cf CLI use a placeholder D1 ID. Integration tests load the built Worker into Miniflare. Before additional adoption inspect maintenance, advisories, notices, install scripts, runtime exports and production size. Review upgrades in small groups.

| Candidate | Recommendation and cost |
| --- | --- |
| npm, strict TypeScript, [Vite](https://vite.dev/guide/build), [Cloudflare plugin](https://developers.cloudflare.com/workers/vite-plugin/) | One lockfile, local runtime parity. Check compatible tool versions, emitted syntax and CSS. Tooling stays off the client. Prefer current cf workflow once verified. |
| [React](https://react.dev/learn/build-a-react-app-from-scratch), [React Router](https://reactrouter.com/start/modes), [Query](https://tanstack.com/query/latest/docs/framework/react/installation) | Declarative routes and a single server cache. Avoid loader duplication and SSR complexity. Measure initial JS on the iPad. Local drafts and URL filters need no store. |
| CSS tokens, [Tailwind](https://tailwindcss.com/docs/compatibility), [shadcn/ui](https://ui.shadcn.com/docs), Lucide | CSS first. Gate utilities and copied primitives on browser support. Own accessibility fixes and review generated code and transitive dependencies. Import only needed icons, keep license notices. |
| Zod and React Hook Form | Zod for shared validation. Import schemas selectively. Start with native forms, consider the form library when repeating ingredient fields justify extra client code. |
| [Hono](https://hono.dev/docs/getting-started/cloudflare-workers), [openid-client](https://github.com/panva/openid-client) | Worker-native routing and a standards client over hand-written token logic. Pin supported versions, verify Web Crypto, issuer validation and CPU with synthetic tests. |
| [Drizzle](https://orm.drizzle.team/docs/connect-cloudflare-d1) | Supported D1 adapter, useful for larger typed joins. Start with D1 prepared statements and SQL migrations to avoid a second migration authority and transaction assumptions. |
| [Temporal polyfill](https://github.com/js-temporal/temporal-polyfill), [rrule](https://github.com/jkbrzt/rrule), [FullCalendar](https://fullcalendar.io/license) | Test zoned operations server-side. Evaluate bounded recurrence against DST fixtures before choosing a library. Avoid shipping a timezone engine to the tablet. Start with agenda and semantic grids. Compare standard MIT plugins if week interactions justify their JS and accessibility cost. Exclude premium plugins. |
| Vitest, Testing Library, Playwright, ESLint and Prettier | Development-only. Verify plugin/runner compatibility and browser downloads in Phase 1. Prefer behavior tests to snapshot churn. |

### Initial license and maintenance screen

The upstream repositories for [React](https://github.com/facebook/react), [Vite](https://github.com/vitejs/vite), [React Router](https://github.com/remix-run/react-router), [Query](https://github.com/TanStack/query), [Tailwind](https://github.com/tailwindlabs/tailwindcss), [shadcn/ui](https://github.com/shadcn-ui/ui), [Zod](https://github.com/colinhacks/zod), [React Hook Form](https://github.com/react-hook-form/react-hook-form), [Hono](https://github.com/honojs/hono) and openid-client identify MIT licensing. [Drizzle](https://github.com/drizzle-team/drizzle-orm) identifies Apache-2.0. [Lucide](https://lucide.dev/license) includes ISC and MIT notices. Check the actual distributed packages and copied files before shipping.

Current integration documentation supports evaluating this stack. The highest maintenance risks are the browser support floor, copied UI components, calendar edge cases and matching Cloudflare tooling to the test runner. Before each adoption record the selected version, maintenance evidence, advisories, license, alternatives and measured impact in the change review. Keep calendar and media code out of the initial grocery route. Measure gzipped transfer and cold interactive time before adding a UI kit or broad polyfills.

See [ADR 2](adr/0002-browser.md) for compatibility and [ADR 4](adr/0004-contracts.md) for future integrations.
