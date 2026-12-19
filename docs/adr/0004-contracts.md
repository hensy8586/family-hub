# ADR-0004: Typed REST, guarded writes and visible polling

- Status: Accepted
- Accepted: 2026-12-19
- Date: 2026-12-18
- Related ADRs: [0001](0001-topology.md), [0002](0002-browser.md), [0003](0003-data.md)

## Context

Phones and a mounted screen can change the same item. The household tolerates modest refresh delay as a working assumption.

## Decision drivers

Simple clients, clear failures, stable integrations and no silent overwrites.

## Options considered

Hono RPC infers client types quickly but couples clients to router types. GraphQL adds schema/execution overhead. WebSockets or offline queues reduce latency or improve disconnected use at the cost of ordering, replay and conflict handling.

## Decision

Share Zod schemas for REST. Use TanStack Query for remote data, local drafts and URL filters. Mutate immediately with versions and retry keys. Refetch on invalidation, visibility and approximately every 30 seconds while active.

## Rationale

A bounded dashboard read fits the expected load. REST allows future clients to reuse contracts without importing server code.

## Consequences

Online writes only. Show pending and conflict states. A later API or AI adapter requires distinct scopes and approval.

## Risks and mitigations

Hidden tabs throttle timers. Refresh on resume. Test two-client collisions, stale response order, replay and rejected transfers.

## Revisit criteria

Revisit with evidence of poor store connectivity, unacceptable latency, quota pressure or external consumer requirements.

## References

[API contract](../API_CONTRACTS.md) · [Query defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)
