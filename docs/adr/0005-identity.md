# ADR-0005: Personal Google sign-in and paired display sessions

- Status: Accepted
- Accepted: 2026-12-19
- Date: 2026-12-18
- Related ADRs: [0001](0001-topology.md), [0003](0003-data.md), [0004](0004-contracts.md)

## Context

A permanently visible device can be used by guests or lost. A shared adult login would grant broad access and obscure attribution.

## Decision drivers

Individual identity, explicit enrollment, low administration and revocation from another device.

## Options considered

Cloudflare Access can gate the origin but still needs application scope and device policy. Password accounts add recovery responsibilities. A restricted normal login is simpler but risks leaving Google access on the tablet.

## Decision

Use Google OIDC code flow with verified preauthorization, stable subject binding, D1-backed opaque cookies and active membership checks. Pair a limited display session through personal approval.

## Rationale

Adults manage their own identity with Google. A separate display session can be revoked independently and can record actions honestly as shared.

## Consequences

Pairing and periodic renewal add work. A browser holder can see permitted content. New personal logins depend on Google.

## Risks and mitigations

Fail closed for unlisted accounts. Expire challenges, protect mutations against CSRF, clear on revoke and minimize shared privileges. Confirm allowed display content with the owner.

## Revisit criteria

Reconsider if Google access is impractical, pairing proves too complex or visibility and member roles change.

## References

[Google OIDC](https://developers.google.com/identity/openid-connect/openid-connect) · [Security](../SECURITY.md)
