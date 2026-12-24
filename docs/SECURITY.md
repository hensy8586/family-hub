# Privacy and security

## Implemented local boundary

Only the Vite development server registers the loopback-only synthetic session issuer. It checks the request origin and accepts three fixed practice choices. Anyone using that preview can assume any of them. Never enter household data or expose the dev server. Its HTTP-only, SameSite Strict practice cookie expires in 24 hours. The production bundle reads a separate host-prefixed cookie and contains no issuer. Always confirm the intended trusted HTTPS origin before enabling live authentication.

The Worker resolves the token digest, active membership, household, session kind, absolute expiry, idle cutoff and revocation. Unsafe authenticated requests also require matching Origin and a session-bound CSRF header. Adults can revoke household display sessions. Kitchen reads counts and lists without notes and can add or check groceries only. It hides private views on suspension or a failed refresh. A new local practice login remains possible after revocation. [Tests](TESTING.md) use synthetic sessions.

## Release policy

The following design requires separate live provider and display approval. No real Google exchange, device enrollment, production session rotation or live rate limiting is implemented.

Assume the origin is reachable by anyone. Google establishes identity. The Worker alone decides household access. The tablet is physically accessible to visitors. Treat the browser, uploaded files, remote documentation and automation input as untrusted. See [ADR 5](adr/0005-identity.md).

## Personal sign-in

1. An operator preauthorizes exactly the two adults outside the public API. Start a server-side authorization code flow for OpenID Connect with minimal identity/email scopes. Use an exact registered HTTPS callback, a fixed same-origin return path, short-lived browser-bound state, nonce and PKCE S256. Reject replay and unsolicited callbacks.
2. Use a maintained Worker-compatible OIDC client. Exchange the code on the server. Validate provider signature, issuer, audience/authorized party, expiry and nonce. Require verified email for first enrollment, match a pending invitation exactly and confirm the intended account out of band before binding it once to canonical issuer + subject. No automatic linking by changed or recycled address. No calendar scope or stored Google refresh token.
3. Create an opaque random session, store only a digest in D1, send a `__Host-` cookie with Secure, HttpOnly, SameSite=Lax, Path=/ and no Domain. Rotate on authentication or privilege changes. Propose 7 days idle and 30 days absolute for people. Polling does not extend idle time. Strip callback parameters via redirect. Suppress query strings in logs.
4. Check active session, membership, capability and expiry on every protected request. Scope all reads, joins and writes, including referenced parents. Recheck write authority atomically. Logout revokes server-side, expires cookie and clears client state. Account removal revokes dependent display sessions too.

## Mounted iPad

Recommend a paired, restricted session sponsored by a member. Show a temporary pairing code on the iPad, require approval from a signed-in personal device after comparing codes and permissions. Bind redemption to the requesting browser with a high-entropy secret. Expire after five minutes, limit attempts and consume once. Never leave a bearer link on the wall. This avoids leaving Google signed in on a shared device.

| Operation | Personal adult | Paired display |
| --- | --- | --- |
| View shared lists, schedule, tasks, recipes and protected photos | Yes | Yes, subject to visible household content approval |
| Add/check groceries, complete a task, follow a recipe | Yes | Yes, attributed to display |
| Edit other records, delete, export, pair, change access or household settings | Yes within policy | Denied server-side |

Propose 30-day absolute display expiry with explicit re-pairing, remote session list and revoke. Provide a manual privacy lock. Mask on background/resume until refreshed. Blank the mounted display after two missed refreshes or immediately on a 401. A disconnected screen cannot receive instant revocation. Keep personal sessions off the mount, avoid sensitive notes in summaries, and require a supported, patched device before persistent use. If visitors seeing the shared content is unacceptable, restrict it to a redacted view or require personal unlock.

## Threats and release checks

| Failure | Controls and verification |
| --- | --- |
| Unlisted user, copied record URL or lost tablet | Deny by default. Test revoked, expired, foreign-household and restricted principals on every route including media and export. No shared dashboard URL bypass. |
| Cross-site write or injected recipe | Require exact trusted Origin and session-bound CSRF header for unsafe authenticated actions, JSON or explicitly approved upload types, strict same-origin policy and no mutations by GET except protected OAuth callback. Render plain text, avoid raw HTML, use CSP with self-hosted scripts, frame-ancestors none, no-referrer and nosniff. Test hostile text and invalid origins. |
| Photo disclosure, oversized upload | Private R2 only via scoped Worker. Limit size and dimensions, validate bytes, allow safe raster types, reject active formats, strip location metadata before persistence, serve fixed types. Confirm processing fits runtime before enabling. |
| Credential or private data leak | Worker secrets and ignored local files only. No frontend secret variables. No real data in fixtures, screenshots, prompts, CI, analytics or exports of credentials. Encrypt backups separately and restrict access. |
| Abuse, replay, exhaustion | Bound requests, ranges and retries. Throttle sign-in/pairing per source and challenge. Check provider limits and errors. Test duplicate submissions. Reject requests when authorization storage is unavailable. |
| Dependency or operator error | Review lockfile, licenses, install scripts, secret exclusions and migration diffs. Isolate local test login from production builds. Test rollback and forced reauthentication after restore. |

Before release review these controls with synthetic accounts, record residual risk and resolve high-impact findings. If compromised, restrict access, revoke affected sessions and provider secrets, preserve sanitized evidence, assess exposed records and restore only from verified copies.

Guidance from [Google OIDC](https://developers.google.com/identity/openid-connect/openid-connect), [OAuth security BCP](https://www.rfc-editor.org/rfc/rfc9700.html), [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
