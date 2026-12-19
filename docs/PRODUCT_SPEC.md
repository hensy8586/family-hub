# Family Hub product specification

Two adults share one private household from home or away. One person can add milk on a phone while the other shops, glance at the next appointment from the kitchen, or cook 包子 without losing a place in the instructions. Additional members should fit the model. Public signup, commercial tenancy and billing are outside scope.

The following is the proposed first household release. Groceries is the first **validation milestone**, not the whole release. IDs connect requirements to the [backlog](BACKLOG.md). Timing, permission and retention defaults are proposals for review.

## Shared requirements

| ID | Capability | Observable acceptance |
| --- | --- | --- |
| P1 | Private access | Each adult signs in independently. An unlisted account, a revoked session and a different household cannot read or change private data, including through copied links, photos and exports. A lost display can be disconnected from a phone. |
| P2 | Shared state | Changes save immediately when connected. A healthy, visible second device sees them on its next refresh (target 30 seconds plus request time). Resume refreshes immediately. Offline, failed and conflicting saves are clearly distinguished. A draft survives a conflict. |
| P3 | Everyday use | Full personal workflows work by touch and keyboard on phone, tablet in both orientations and desktop. Common targets are at least 44×44 CSS px. Test English and Chinese, large text, high contrast, reduced motion and empty/loading/error states. |
| P4 | Continuity | Adults can retrieve the household in versioned JSON, recipes in readable Markdown and useful tables in CSV. Restore a sample into an empty environment with history, relationships, Unicode and any photo bytes intact. |
| P5 | Operations | Aim for $0 recurring core hosting at household load. No routine server maintenance, public family content or paid activation by default. Measure usage and test recovery before depending on the app. |

## Modules and acceptance scenarios

### G1–G3 · Groceries

- **G1** Create, rename and delete lists such as Costco and Hy-Vee. Add, edit, move and delete items with name, quantity, unit, category and optional notes. A move removes the item from its source and preserves its identity and details in the destination. Confirm list removal with the affected count.
- **G2** A shopper enters successive names without reopening a form. One tap checks an item. Show active and completed sections, allow restore and undo, search by text and filter by category/status. Long names wrap without shrinking the target.
- **G3** Two adults can add different items concurrently. Repeated delivery of one save creates one item. Competing edits to the same item offer recovery without silently overwriting either draft. A failed check-off returns to a usable state.

### T1–T3 · Tasks

- **T1** Create, edit, remove, complete and reopen one-time or recurring tasks. Support title, description, optional member assignment, optional due date for one-time tasks, priority and category. An unassigned task remains visible. Filter by status, assignee and category. Show upcoming, overdue and completed work.
- **T2** Offer daily, weekly, monthly and yearly schedules with positive intervals, including every other week. Completing Tuesday leaves next Tuesday open. Reopening records who changed what and when. A missed occurrence stays overdue. Distinguish one occurrence from a series before editing or deleting.
- **T3** Dated tasks appear once in Calendar and link back to Tasks. Changing a due date moves the entry. Undated work remains in Tasks and the Home summary.

### C1–C3 · Calendar

- **C1** Month, week and agenda views highlight today. Create, edit and delete timed, all-day, multi-day and repeating events with title, description, location and category. Include birthdays, anniversaries and other important dates. Show upcoming dates on Home.
- **C2** Default to configurable `America/Chicago`. A weekly 09:00 appointment remains at 09:00 in its event zone through both DST changes. All-day birthdays keep the same date on a traveling phone. The last displayed day of a multi-day event is included exactly once.
- **C3** Reschedule or cancel one instance without disturbing siblings. Confirm future series changes. Month, week, agenda and Home agree on the same occurrences.

### R1–R3 · Recipes

- **R1** Create, read, edit, delete, favorite and search English, Chinese or mixed recipes by name, ingredient, category and tag. Preserve description, category, tags, prep/cook minutes, servings, ordered ingredients and instructions, personal notes and adjustments. Finding 番茄 in an ingredient must find 番茄炒蛋.
- **R2** Changing four servings to six shows ¾ cup for a ½ cup ingredient and leaves “to taste” unchanged. Select ingredients, preview quantities and destination, then add once to Groceries. Later recipe edits leave the shopping list intact.
- **R3** Cooking mode offers large text, reachable previous/next controls, visible progress and access to ingredients. A timer or refresh never navigates away mid-recipe. Offer wake lock when supported and explain device settings otherwise.

### H1–H2 · Home and kitchen

- **H1** Show household date/time, today's schedule, upcoming important dates, overdue and outstanding tasks, list summaries, quick entry for groceries, tasks and events where permitted, and cookbook access. Prioritize what to do next. Updates on another device flow through P2.
- **H2** Kitchen mode refreshes while visible, supports portrait and landscape, a nighttime palette and configurable idle return (including off). Never interrupt editing, pending saves or cooking. Offer installation and wake lock where supported. Browser use remains complete without either. Screen brightness and reliable sleep prevention remain device controls.

## Scope boundaries

- **Conditional R4** includes private photo upload, display, removal, backup and export with metadata. Recommend enabling after the core cookbook passes recovery and R2 billing is approved. Without approval, ship text recipes and retain R4 as the next cookbook enhancement.
- **Post-MVP** includes more complex recurrence rules, ICS import/export, shopping history, suggestions, templates, prices, offline writes and notifications. Preserve calendar semantics for later exchange.
- **Future possibilities** include Google/Apple calendar sync, meals linked to recipes, inventory, maintenance, travel, reminders, recipe extraction, natural-language actions and scoped AI/API or MCP clients. No speculative endpoints or background services.
- **Assumptions** include online shopping for writes, shared household visibility of recipe notes and favorites, and a restricted mounted display. A personal sign-in on a tablet supports full editing. See [security](SECURITY.md) for the proposed permission split.
