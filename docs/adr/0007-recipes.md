# ADR-0007: Preserve recipe quantities and private media

- Status: Accepted
- Accepted: 2026-12-19
- Date: 2026-12-18
- Related ADRs: [0003](0003-data.md), [0004](0004-contracts.md)

## Context

Family recipes mix exact fractions with informal instructions. Shopping quantities change independently. Photos can outlive a database restore.

## Decision drivers

Faithful scaling, low friction entry, portable content and bounded storage.

## Options considered

Free text alone is easy to save but loses scaling. Floats invite cumulative rounding. A live ingredient link can unexpectedly rewrite a list. Inline image blobs consume limited D1 space.

## Decision

Use ordered structured lines with exact rational or literal amounts, scale from base yield and copy selected lines at confirmation. Store optional immutable photo objects in private R2 with D1 metadata after separate approval.

## Rationale

Separating source amounts from display preserves original family measurements. Independent shopping lines reflect purchase intent. Object storage can scale separately.

## Consequences

Transfers are intentional snapshots. Photo publication and backups span two stores. R2 requires enrollment even with modest usage.

## Risks and mitigations

Reject invalid denominators and stale selections. Use idempotent transfers, staged object publication and verified media manifests. Keep the text cookbook usable without billing.

## Revisit criteria

Revisit if inventory requires unit conversion, recipes need private variants or processing and storage costs increase.

## References

[R2 enrollment](https://developers.cloudflare.com/r2/get-started/) · [Restore plan](../DEPLOYMENT.md)
