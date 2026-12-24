import type {
  EventDraft,
  EventPayload,
  EventRecord,
  EventSpan,
  ResolvedSpan,
  Replacement,
  EventOccurrence,
} from '../contracts/calendar'
import { daysBetween, shiftDate, isSlot, slotsIn } from './task-dates'

const day = 86400000
const localNumber = (value: string) => Date.parse(value + ':00Z')
export const utcDate = (date: string) => new Date(date + 'T00:00:00Z')
export const dateOf = (date: Date) => date.toISOString().slice(0, 10)
export function weekStart(date: string) {
  return shiftDate(date, -((utcDate(date).getUTCDay() + 6) % 7))
}
export function monthStart(date: string) {
  return date.slice(0, 7) + '-01'
}
export function shiftMonth(date: string, months: number) {
  const d = utcDate(monthStart(date))
  d.setUTCMonth(d.getUTCMonth() + months)
  return dateOf(d)
}

// Reuse immutable formatters and bound the cache because zone names come from input.
const formatters = new Map<string, Intl.DateTimeFormat>()
export function localMinute(at: number, zone: string) {
  let formatter = formatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    if (formatters.size >= 16) formatters.clear()
    formatters.set(zone, formatter)
  }
  const parts = formatter.formatToParts(new Date(at))
  const value = (key: string) => parts.find((part) => part.type === key)?.value
  return (
    value('year') +
    '-' +
    value('month') +
    '-' +
    value('day') +
    'T' +
    value('hour') +
    ':' +
    value('minute')
  )
}

// Sample offsets on each side of the date, then keep only exact zone round trips.
// Modern IANA offsets have minute precision. A gap has no match; a fold has two.
export function localInstants(local: string, zone: string) {
  const wall = localNumber(local)
  if (!Number.isFinite(wall)) return []
  const offsets = new Set(
    [-day, 0, day].map((delta) => {
      const probe = wall + delta
      return localNumber(localMinute(probe, zone)) - probe
    }),
  )
  return [...offsets]
    .map((offset) => wall - offset)
    .filter((at) => localMinute(at, zone) === local)
    .sort((a, b) => a - b)
}

export function resolveSpan(span: EventSpan, fixedEarlier = false): ResolvedSpan {
  if (span.kind === 'allDay') return span
  function resolve(value: string, fold: 'earlier' | 'later' | undefined) {
    const instants = localInstants(value, span.kind === 'timed' ? span.zone : 'UTC')
    if (!instants.length)
      throw new RangeError(
        'That local time does not exist. Choose a time outside the clock change.',
      )
    if (instants.length > 1 && !fold && !fixedEarlier)
      throw new RangeError('That time occurs twice. Choose the earlier or later time.')
    return instants[fold === 'later' && !fixedEarlier ? instants.length - 1 : 0]!
  }
  const start = resolve(span.start, span.startFold),
    end = resolve(span.end, span.endFold)
  if (end <= start) throw new RangeError('The end must be after the start.')
  return { ...span, startUtc: new Date(start).toISOString(), endUtc: new Date(end).toISOString() }
}
export function resolveEvent(draft: EventDraft): EventPayload {
  const span = resolveSpan(draft.span, !!draft.repeat)
  if (draft.repeat) {
    if (draft.repeat.until && draft.repeat.until < span.start.slice(0, 10))
      throw new RangeError('The last repeat date must be on or after the first date.')
    if (duration(span) > 366 * day)
      throw new RangeError('A repeating event can span up to 366 days.')
  }
  return { ...draft, span }
}
const duration = (span: ResolvedSpan) =>
  span.kind === 'allDay'
    ? daysBetween(span.start, span.end) * day
    : Date.parse(span.endUtc) - Date.parse(span.startUtc)
const ruleOf = (event: EventPayload) => ({
  recurrence: event.repeat?.frequency ?? null,
  dueDate: event.span.start.slice(0, 10),
  step: event.repeat?.step ?? 1,
  untilDate: event.repeat?.until ?? null,
})
const slotOf = (span: ResolvedSpan, date: string) =>
  span.kind === 'allDay' ? date : date + span.start.slice(10)
export function validEventSlot(record: EventRecord, slot: string) {
  if (!record.event.repeat) return slot === 'once'
  const date = slot.slice(0, 10)
  if (
    slot !== slotOf(record.event.span, date) ||
    !isSlot(ruleOf(record.event), date) ||
    (record.stopBefore && date >= record.stopBefore)
  )
    return false
  return (
    record.event.span.kind === 'allDay' || localInstants(slot, record.event.span.zone).length > 0
  )
}

export function calendarDays(span: ResolvedSpan, zone: string) {
  if (span.kind === 'allDay') return { firstDay: span.start, lastDay: shiftDate(span.end, -1) }
  return {
    firstDay: localMinute(Date.parse(span.startUtc), zone).slice(0, 10),
    lastDay: localMinute(Date.parse(span.endUtc) - 1, zone).slice(0, 10),
  }
}

function spanFor(span: ResolvedSpan, date: string): ResolvedSpan | null {
  const length = duration(span)
  if (span.kind === 'allDay')
    return { kind: 'allDay', start: date, end: shiftDate(date, length / day) }
  const start = slotOf(span, date)
  const at = localInstants(start, span.zone)[0]
  if (at === undefined) return null
  const end = at + length
  return {
    kind: 'timed',
    zone: span.zone,
    start,
    end: localMinute(end, span.zone),
    startUtc: new Date(at).toISOString(),
    endUtc: new Date(end).toISOString(),
  }
}

export type Exception = { slot: string; version: number; replacement: Replacement | null }
export function projectEvent(
  record: EventRecord,
  exceptions: Exception[],
  from: string,
  to: string,
  zone: string,
) {
  const { event } = record
  const overrides = new Map(exceptions.map((entry) => [entry.slot, entry]))
  const starts = event.repeat
    ? slotsIn(
        { ...ruleOf(event), stopBefore: record.stopBefore },
        shiftDate(from, -Math.ceil(duration(event.span) / day) - 2),
        shiftDate(to, 2),
      )
    : []
  const entries: EventOccurrence[] = []
  function push(slot: string, item: Replacement, exceptionVersion: number) {
    const days = calendarDays(item.span, zone)
    if (days.lastDay >= from && days.firstDay < to)
      entries.push({
        ...item,
        ...days,
        id: record.id,
        slot,
        version: record.version,
        exceptionVersion,
        recurring: !!event.repeat,
        original: event,
      })
  }
  function baseline(date?: string) {
    const slot = date ? slotOf(event.span, date) : 'once'
    if (overrides.has(slot)) return
    const span = date ? spanFor(event.span, date) : event.span
    if (span) push(slot, { ...fields(event), span }, 0)
  }
  if (event.repeat) for (const start of starts) baseline(start)
  else baseline()
  for (const entry of exceptions)
    if (entry.replacement) push(entry.slot, entry.replacement, entry.version)
  return entries
}

export function fields(
  value: Pick<EventDraft, 'title' | 'description' | 'location' | 'category' | 'important'>,
) {
  const { title, description, location, category, important } = value
  return { title, description, location, category, important }
}
