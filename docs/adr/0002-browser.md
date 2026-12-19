# ADR-0002: Choose browser support from the kitchen device

- Status: Accepted
- Accepted: 2026-12-19
- Phase 1 approval condition (2026-12-19) — iPad mini 4 running iPadOS 15.x is the provisional minimum, including early 15.x. Actual model, installed OS and physical compatibility remain unverified. Prefer progressive enhancement and targeted fallbacks. Complete [FH-01 device checks](../FH-01.md) before kitchen sign-off.
- Date: 2026-12-18
- Related ADRs: [0001](0001-topology.md), [0004](0004-contracts.md)

## Context

The exact iPad mini is unknown. Current Vite defaults and Tailwind 4 target Safari 16.4 or newer. Query documents Safari 15 or newer.

## Decision drivers

One interactive UI, legible text, low startup cost and a secure browser.

## Options considered

An unconditional modern build risks a blank screen. A parallel legacy client doubles UI maintenance. Server-rendered forms reduce JS but complicate rich calendar and shared draft behavior.

## Decision

Prove the device first. Prefer a React SPA with declarative routing, CSS tokens, native controls and selectively adopted shadcn components. Gate Tailwind and build targets on the device result. Add a manifest and icons later. Defer a service worker until offline needs justify it.

## Rationale

One component system supports touch and desktop. Plain CSS avoids an early dependency on modern color and cascade features. The pilot establishes how much compatibility work is justified.

## Consequences

Hash and cache public immutable assets, revalidate HTML, keep private content out of persistent caches. No offline cold-start guarantee. Installability varies.

## Risks and mitigations

Lowering a JS target cannot fix CSS, browser APIs or OS security. Run FH-01, test resume and verify real Safari. Prefer a supported device to a permanent insecure session.

## Revisit criteria

Revisit after measuring the iPad, when browser support changes or if offline shopping becomes essential.

## References

[Vite](https://vite.dev/guide/build) · [Tailwind](https://tailwindcss.com/docs/compatibility) · [Query](https://tanstack.com/query/latest/docs/framework/react/installation) · [Test plan](../TESTING.md)
