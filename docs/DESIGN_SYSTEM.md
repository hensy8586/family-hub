# Design direction · a shared kitchen daybook

A household member should be able to glance across the kitchen and see what comes next, or check off milk with a thumb while holding a basket. Give the next commitment the most visual weight. Keep time, action and person aligned in a simple reading order. Use familiar list rows and space to group related work. Avoid a wall of identical statistic cards.

## Shell foundations

The [shell stylesheet](../src/web/ui/styles.css) owns day and night tokens. Home uses a serif greeting, a compact Chicago clock, original local illustrations and four destination links. Navigation moves to the bottom through 960 CSS px. The manual theme lasts for the current page session. The larger kitchen clock, automatic theme, schedules and editors below are future goals.

| Semantic token | Light | Role |
| --- | --- | --- |
| canvas | `#FBF8F1` | Warm paper background |
| surface | `#FFFFFF` | Raised sheet or focused editor |
| ink | `#202D29` | Titles and body |
| muted | `#53635C` | Supporting time, unit or person |
| action | `#286450` | Primary button with white label, focus on light surfaces, selected control |
| attention | `#A23528` | Error or overdue with explicit text and icon |

Night mode uses deep green `#20342E`, warm ink `#F7F2E8` and mint `#ACDCC5` for active states. Provide manual and household-time selection. Recheck all component states including errors in each theme. Static contrast calculations give 13.48:1 ink on canvas, 5.99:1 secondary on canvas, 6.93:1 white on action and 11.82:1 night ink on night canvas. These do not establish rendered accessibility.

- Use a local system sans stack with PingFang SC and available CJK sans fallbacks. Keep titles left aligned, reserve tabular numerals for clock and times. Use rems with a nominal 16–18 px body at 1.5 line height, 20–24 px section titles, 28–36 px screen title, 24–32 px cooking steps and 48–64 px clock. Allow font scaling and mixed-script wrapping.
- Space scale 4, 8, 12, 16, 24, 32, 48 px. Start with 16 px phone gutters and 24–32 px above. Limit reading columns to about 65 characters. Use an 8 px control radius, larger corners for sheets only. Hierarchy comes from type and spacing before borders and elevation.
- Build semantic CSS tokens before screens. Reuse labeled fields, list row, check control, status message, sheet/dialog, date strip and quantity editor. Keep data fetching outside primitives. Prefer explicit variants over interacting boolean flags. Use icon + label for unfamiliar actions. Keep repeated controls in a predictable place.

## Layout sketches

Phone shopping keeps entry and completion in thumb reach. Check only via a generous labeled target. A separate details control prevents accidental edits.

```text
Hy-Vee                     Lists
Still needed
[ ] Napa cabbage          1 head
[ ] 牛奶                   1 gal
Completed (3)               Show
[ Add an item…           ] [ + ]
Home  Groceries  Tasks  Calendar  Recipes
```

Kitchen landscape anchors the day on a continuous schedule. Place the most useful actions at the reachable edge. In portrait stack the schedule, tasks and shopping, keeping the next event visible above the fold.

```text
Wednesday, May 12                         4:20 PM
Today                           Still to do
 4:45  Pick up groceries        [ ] Take bins out
 6:00  Dinner                   [ ] Water plants
                                Hy-Vee · 2 left
Coming up                       [ Add an item ]
 Fri   Anniversary              [ Open cookbook ]
```

| Width in CSS px | Navigation and density |
| --- | --- |
| < 640 | Five labeled bottom destinations, safe-area padding, single column. Allow compact labels or wrapping at narrow widths. Agenda first, full-screen editor. Keep entry visible with software keyboard. |
| 640–1023 | Compact navigation, portrait stack or split according to remaining width. Comfortable line lengths. Month cells open a readable day list. |
| ≥ 1024 | Optional side rail and split detail editor. Week view and recipe editing gain space. Mounted mode can hide the rail and stays touch-first. |

Use available width and user-selected mode, never infer keyboard or touch from viewport alone. Cooking mode pins progress and back/next within reach, preserves the current step on refresh and asks before replacing an in-use revision. Keep idle return disabled during drafts, mutations, dialogs and cooking. Return only after real inactivity. Network refresh must not reset the timer. Expose wake lock as best effort with a visible fallback.

## Interaction acceptance

Aim for [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Provide keyboard alternatives to dragging, visible unobscured focus, names and associated errors, logical heading order, native controls and dialog focus restoration. Minimum 44×44 CSS px targets as a product rule. Meet 4.5:1 text contrast, 3:1 for large text and meaningful control boundaries. Respect zoom, reduced motion and no-hover use. Do not announce clock ticks or steal focus on sync.

Keep stable layout while loading. An empty list invites “Add your first item”. Distinguish no matches from no data. Show unsaved changes, retry and time of last success in plain language. Announce changes politely. Offer undo for check-off and confirmation for destructive batches. Validate with the [rendered review loop](TESTING.md) before declaring a screen complete.
