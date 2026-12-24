import { expect, it } from 'vitest'
import {
  calendarDays,
  localInstants,
  projectEvent,
  resolveEvent,
  resolveSpan,
  shiftMonth,
  weekStart,
} from '../../src/domain/calendar-time'
import type { EventDraft, EventRecord } from '../../src/contracts/calendar'
const details = {
  title: 'Family dinner',
  category: 'Family' as const,
  description: '',
  location: '',
  important: false,
}
const id = '11111111-1111-4111-8111-111111111111'
const zone = 'America/Chicago'
function record(event: EventDraft): EventRecord {
  return { id, version: 1, stopBefore: null, event: resolveEvent(event) }
}
it('rejects gaps and requires a choice for a one-time fold', () => {
  expect(localInstants('2026-03-08T02:30', zone)).toEqual([])
  const span = { kind: 'timed' as const, start: '2026-11-01T01:15', end: '2026-11-01T01:45', zone }
  expect(() => resolveSpan(span)).toThrow(/twice/)
  expect(resolveSpan({ ...span, startFold: 'earlier', endFold: 'later' })).toMatchObject({
    startUtc: '2026-11-01T06:15:00.000Z',
    endUtc: '2026-11-01T07:45:00.000Z',
  })
})
it('keeps weekly wall time through both Chicago changes and skips nonexistent starts', () => {
  const repeated = record({
    ...details,
    span: { kind: 'timed', start: '2026-03-01T09:00', end: '2026-03-01T10:00', zone },
    repeat: { frequency: 'weekly', step: 1, until: null },
  })
  expect(
    projectEvent(repeated, [], '2026-03-01', '2026-03-10', zone).map((o) => o.span),
  ).toMatchObject([
    { start: '2026-03-01T09:00', startUtc: '2026-03-01T15:00:00.000Z' },
    { start: '2026-03-08T09:00', startUtc: '2026-03-08T14:00:00.000Z' },
  ])
  expect(
    projectEvent(repeated, [], '2026-10-25', '2026-11-03', zone).map((o) => o.span),
  ).toMatchObject([
    { start: '2026-10-25T09:00', startUtc: '2026-10-25T14:00:00.000Z' },
    { start: '2026-11-01T09:00', startUtc: '2026-11-01T15:00:00.000Z' },
  ])
  const early = record({
    ...details,
    span: { kind: 'timed', start: '2026-03-01T02:30', end: '2026-03-01T03:00', zone },
    repeat: { frequency: 'weekly', step: 1, until: null },
  })
  expect(projectEvent(early, [], '2026-03-08', '2026-03-09', zone)).toEqual([])
})
it('uses the first fold offset and elapsed duration for repeats', () => {
  const repeated = record({
    ...details,
    span: { kind: 'timed', start: '2026-10-25T01:30', end: '2026-10-25T02:30', zone },
    repeat: { frequency: 'weekly', step: 1, until: null },
  })
  expect(projectEvent(repeated, [], '2026-11-01', '2026-11-02', zone)[0]?.span).toMatchObject({
    startUtc: '2026-11-01T06:30:00.000Z',
    endUtc: '2026-11-01T07:30:00.000Z',
  })
})
it('includes an overlapping multi-day event once and excludes the end date', () => {
  const event = record({
    ...details,
    span: { kind: 'allDay', start: '2026-12-30', end: '2027-01-03' },
    repeat: null,
  })
  expect(projectEvent(event, [], '2027-01-01', '2027-01-07', 'Asia/Tokyo')).toMatchObject([
    { firstDay: '2026-12-30', lastDay: '2027-01-02' },
  ])
  expect(projectEvent(event, [], '2027-01-03', '2027-01-10', zone)).toEqual([])
  expect(weekStart('2027-01-01')).toBe('2026-12-28')
  expect(shiftMonth('2026-12-31', 1)).toBe('2027-01-01')
})
it('skips missing leap dates and moves exceptions without their original occurrence', () => {
  const event = record({
    ...details,
    span: { kind: 'allDay', start: '2024-02-29', end: '2024-03-01' },
    repeat: { frequency: 'yearly', step: 1, until: null },
  })
  const moved = {
    slot: '2024-02-29',
    version: 1,
    replacement: {
      ...details,
      span: { kind: 'allDay' as const, start: '2025-03-02', end: '2025-03-03' },
    },
  }
  expect(projectEvent(event, [moved], '2025-02-28', '2025-03-04', zone)).toMatchObject([
    { slot: '2024-02-29', firstDay: '2025-03-02' },
  ])
  expect(projectEvent(event, [moved], '2024-02-29', '2024-03-01', zone)).toEqual([])
  expect(projectEvent(event, [], '2028-02-28', '2028-03-02', zone)).toMatchObject([
    { slot: '2028-02-29' },
  ])
})
it('uses household days and excludes midnight end on both DST boundaries', () => {
  for (const date of ['2026-03-08', '2026-11-01']) {
    const end = date === '2026-03-08' ? '2026-03-09' : '2026-11-02'
    const span = resolveSpan({ kind: 'timed', zone, start: date + 'T00:00', end: end + 'T00:00' })
    expect(calendarDays(span, zone)).toEqual({ firstDay: date, lastDay: date })
  }
})
