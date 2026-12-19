# ADR-0001: One Worker and a modular monolith

- Status: Accepted
- Accepted: 2026-12-19
- Date: 2026-12-18
- Related ADRs: [0002](0002-browser.md), [0003](0003-data.md), [0004](0004-contracts.md)

## Context

Two adults need remote access to five related features. The project has one maintainer.

## Decision drivers

One release, minimal fixed costs, private data and independent module tests.

## Options considered

A static SPA plus separate API adds origins and release coordination. SSR adds rendering work but can improve first paint. Managed full-stack hosting with Postgres offers mature operational tooling at a higher service count.

## Decision

Deploy Vite assets and a Hono Worker together on one origin. Keep explicit module boundaries and in-process composition. Start with local bindings and promote reviewed builds manually.

## Rationale

Public metadata has little SEO value. Sharing a release keeps UI and contracts in step. Cloudflare supports differentiated static and API routing.

## Consequences

A shared failure domain and some provider coupling. No event bus, services or Cron at launch. Use scrubbed metrics for runtime failures.

## Risks and mitigations

A navigation fallback can obscure API errors. Test worker-first API matching and anonymous deep links. Benchmark against Free CPU limits.

## Revisit criteria

Reconsider for measured first-paint problems, sustained CPU overruns or independently deployed clients.

## References

[Static routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) · [Architecture](../ARCHITECTURE.md) · [Operations](../DEPLOYMENT.md)
