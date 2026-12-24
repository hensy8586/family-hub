# Household data model

Target model for [ADR 3](adr/0003-data.md), [ADR 5](adr/0005-identity.md) and [ADR 6](adr/0006-time.md). The [glossary](../GLOSSARY.md) defines the terms. [SQL migrations](../migrations) 0001–0002 establish households and Chicago as the default zone. 0003 adds memberships and expiring session digests. 0004 adds lists, items and operation receipts. Local membership IDs stand in for future identity bindings. A list’s version doubles as its content revision, so moves advance both lists. Items keep their own versions. Grouped children below will inherit the same household through composite keys.

```mermaid
erDiagram
    USER ||--o{ MEMBERSHIP : holds
    HOUSEHOLD ||--o{ MEMBERSHIP : includes
    MEMBERSHIP ||--o{ SESSION : authorizes
    MEMBERSHIP ||--o| PREFERENCE : selects
    HOUSEHOLD ||--o{ GROCERY_LIST : owns
    GROCERY_LIST ||--o{ ITEM : contains
    HOUSEHOLD ||--o{ TASK : owns
    MEMBERSHIP o|--o{ TASK : assigned
    TASK ||--o{ TASK_INSTANCE : overrides
    TASK_INSTANCE ||--o{ TASK_ACTION : records
    HOUSEHOLD ||--o{ EVENT : owns
    EVENT ||--o{ EVENT_EXCEPTION : overrides
    HOUSEHOLD ||--o{ RECIPE : owns
    RECIPE ||--o{ INGREDIENT : includes
    RECIPE ||--o{ STEP : orders
    RECIPE ||--o{ RECIPE_TAG : classifies
    RECIPE ||--o{ PHOTO : illustrates
    HOUSEHOLD ||--o{ OPERATION : deduplicates
```

## Integrity rules

- Server-generated opaque IDs, UTC creation/update instants and integer version starting at 1 for mutable roots. Use ISO UTC text with fixed precision for instants, validated `YYYY-MM-DD` for dates, local date-time plus IANA zone for repeating wall times. Never sort mixed representations. Use `CHECK` for enums, flags, positivity and exclusive alternatives. Validate calendar reality and lengths in schemas.
- Household-owned tables include non-null `household_id`. Parents expose unique `(household_id,id)`. Every child reference, including optional assignment, uses a matching composite FK. Index referencing columns and begin scoped lookups with household. Authorize each read/write independently. Keys enforce consistency, not viewer permission.
- Use UTF-8 throughout. Preserve entered text, normalize separate search text to NFC, case-fold English, use literal substring matching for Chinese. Escape SQL LIKE metacharacters and bind values. Limit scans to one small cookbook and measure rows read before adding full-text search.
- Each revision protects one editing unit. Child edits to ingredients or steps advance the recipe revision. Grocery lines have independent versions. A destructive list confirmation also checks a content revision bumped on adds, edits, removals and moves. Validate both parents on a move. See [write protocol](API_CONTRACTS.md).
- Archive with `archived_at` and actor, filter through active parents, keep dependent history and offer undo. Deleting a list hides its remaining items, never moved ones. Reopening and unchecking are state transitions. Deactivating a member revokes access while retaining authorship. No automatic permanent purge in MVP. A future explicit purge requires a backup, retention review and approval.

## Tables by owner

| Relation | Core values, relationships and indexes |
| --- | --- |
| Household | Name, zone (default America/Chicago), settings version. Determine “today” here even if a phone travels. |
| User, membership, preference | Unique canonical issuer + subject. Membership unique by household and user, active state, display name. Preference keyed by membership for view choices. Pending allowlist entries are private enrollment records, consumed once. |
| Session | Membership, kind (personal/display), unique token digest, issued, idle/absolute expiry, revoked, last activity and optional device label, theme, idle return. Display linked to approving member for revocation. Index membership + revoked and expiry. One-use login and pairing challenges have separate short-lived storage. |
| Grocery list, item | List name and content revision. Item has list, name, optional quantity text/unit/category/notes, checked instant and actor together or both null. Index household + list + archived + checked + id. |
| Task | Title, details, nullable assignee, priority, category, optional due date, optional inline rule and end bound. Recurrence requires a first date. Index active due dates and assignee. |
| Task instance, action | Migration 0005 materializes exceptions and touched occurrences by household, task and original slot. Store a date override, state and version. Append activity with title, due date and actor snapshots in the same batch. |
| Event, event exception | Migration 0006 stores validated event and temporal fields as JSON under a scoped, versioned row. An exception retains the original date or local date-time as its key and stores a full replacement or cancellation. Reads load active definitions and sparse exceptions per household. Add indexed overlap filters if measured load warrants them. |
| Recipe | Title, description, category, notes/adjustments, nonnegative prep and cook minutes, positive base servings and favorite. Index household + active + title, category and favorite. |
| Ingredient, step, recipe tag | Stable child IDs and unique positions per recipe for ordered ingredients and steps. Ingredient name, quantity variant, unit and note. Step text and optional stage. Unique normalized tag per recipe, index household + tag. |
| Photo (conditional) | Recipe, opaque unique object key, media type, size, digest, dimensions, caption, order and lifecycle (pending/ready/archived). Only ready objects under active recipes may be served. |
| Operation | Unique household + principal + request ID, command fingerprint, result IDs/version and expiry. Retain through supported retry window (propose 24 hours). Avoid copying private request bodies. |

## Occurrences and time

1. A one-time task has a stable `once` key, including when undated. A series has one rule with frequency, interval, start, optional inclusive last date and daily/weekly/monthly/yearly anchor derived from start. Weekly means the same weekday. Skip invalid dates such as April 31 and Feb 29 in non-leap years. Surface the next dates before saving. No implicit move to month end.
2. Use original local date for a recurring task/all-day event and original local date-time in the series zone for a timed occurrence. Keep the key fixed through a move. A generated task starts open at instance version 0. First completion materializes it and appends one action atomically. Reopen appends another. A second completion request with an old version must conflict. Validate the series revision too.
3. Expand only the requested range and overlapping durations. Merge replacements by original key, include moved-in exceptions independently, suppress moved-out and canceled originals. Paginate overdue history back to the first date without dropping older unfinished work. Return a continuation on work limits. Never materialize infinite future rows or rely on midnight jobs.
4. For “this and following”, bound the original series before the split and start a new ID. Preserve history. Preview affected exceptions and reject ambiguous splits with future touched occurrences until explicitly reconciled. Use a whole-series archive for removal, retaining history. Template changes cannot erase completed occurrences.
5. Date intervals are half-open. June 5 through 7 stores June 5 to June 8 exclusive. An open task becomes overdue when its effective due date precedes household today. Timed one-offs store UTC start/end and original zone. Repeats retain local start, zone and positive elapsed duration. Reject nonexistent one-off times, prompt on ambiguous times. For repeats skip nonexistent starts and choose the first offset in a fold. Show this policy in previews. Compute each local day boundary separately, never add 24 hours to midnight.
6. Household zone changes alter display and today. Preserve absolute appointments, explicit series zones and date-only values. Dashboard, week and month use one projection service. Tests include Chicago's 23/25-hour days, overnight events and travel.

## Recipe fidelity and transfer

Represent an amount as either reduced positive integer numerator/denominator, literal text, or unspecified. Store original display text where meaningful and keep the unit separate. Parse exact decimals, mixed numbers and common fractions with bounded integers. Reject zero denominators. Treat “1–2”, “少许” and “to taste” as literals. Scale from base every time by target/base servings, reduce exactly and round only for display. Four to six servings turns 1½ into 2¼. Never infer conversions or merge lines solely by name. Copy the confirmed display amount, unit, name and note into a shopping item, with optional provenance. Source deletion cannot cascade to shopping.

## Evolution

Use additive numbered SQL, reviewed constraints, indexes and deterministic backfills. Test empty and existing synthetic databases, including a foreign-household child rejection and round-trip export. See [migration and recovery](DEPLOYMENT.md).
