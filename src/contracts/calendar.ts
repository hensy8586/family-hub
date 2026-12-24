import { z } from 'zod'
import { dateOnly, frequency } from './tasks'

const text = (size: number) =>
  z
    .string()
    .trim()
    .max(size)
    .refine((s) => !s.includes('\0'))
const minute = z
  .string()
  .refine(
    (s) =>
      s.length === 16 &&
      dateOnly.safeParse(s.slice(0, 10)).success &&
      /^T(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.slice(10)),
  )
const fold = z.enum(['earlier', 'later'])
export const calendarCategory = z.enum([
  'Family',
  'Appointment',
  'Birthday',
  'Anniversary',
  'Other',
])
const allDay = z
  .strictObject({ kind: z.literal('allDay'), start: dateOnly, end: dateOnly })
  .refine((value) => value.start < value.end)
const timed = z.strictObject({
  kind: z.literal('timed'),
  start: minute,
  end: minute,
  zone: text(100).refine(Boolean),
  startFold: fold.optional(),
  endFold: fold.optional(),
})
const span = z.union([allDay, timed])
const instant = z.iso.datetime()
const resolvedSpan = z.union([allDay, timed.extend({ startUtc: instant, endUtc: instant })])
export const eventFields = z.strictObject({
  title: text(160).refine(Boolean),
  description: text(1500),
  location: text(180),
  category: calendarCategory,
  important: z.boolean(),
})
const repeat = z.strictObject({
  frequency,
  step: z.number().int().min(1).max(99),
  until: dateOnly.nullable(),
})
export const eventDraft = eventFields.extend({ span, repeat: repeat.nullable() })
export const replacementDraft = eventFields.extend({ span })
export const eventPayload = eventFields.extend({ span: resolvedSpan, repeat: repeat.nullable() })
export const replacement = eventFields.extend({ span: resolvedSpan })
const slot = z.union([z.literal('once'), dateOnly, minute])
const id = z.uuid()
const revision = z.number().int().nonnegative()
export const eventCommand = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create'), event: eventDraft }),
  z.strictObject({ type: z.literal('edit'), id, event: eventDraft }),
  z.strictObject({ type: z.literal('archive'), id }),
  z.strictObject({ type: z.literal('split'), id, slot, event: eventDraft }),
  z.strictObject({
    type: z.literal('exception'),
    id,
    slot,
    revision,
    replacement: replacementDraft.nullable(),
  }),
])
export const eventRecord = z.strictObject({
  id,
  version: revision,
  stopBefore: dateOnly.nullable(),
  event: eventPayload,
})
export const eventOccurrence = replacement.extend({
  id,
  slot,
  version: revision,
  exceptionVersion: revision,
  firstDay: dateOnly,
  lastDay: dateOnly,
  recurring: z.boolean(),
  original: eventPayload,
})
const taskEntry = z.strictObject({
  taskId: id,
  slot: z.string(),
  date: dateOnly,
  title: z.string(),
  completed: z.boolean(),
})
export const calendarPage = z.strictObject({
  today: dateOnly,
  zone: z.string(),
  from: dateOnly,
  to: dateOnly,
  events: z.array(eventOccurrence),
  tasks: z.array(taskEntry),
})
export const upcomingCalendar = z.strictObject({
  today: dateOnly,
  zone: z.string(),
  events: z.array(eventOccurrence),
})
export const eventSaved = z.strictObject({ id, replayed: z.boolean() })
export type EventDraft = z.infer<typeof eventDraft>
export type EventPayload = z.infer<typeof eventPayload>
export type EventSpan = z.infer<typeof span>
export type ResolvedSpan = z.infer<typeof resolvedSpan>
export type EventRecord = z.infer<typeof eventRecord>
export type EventOccurrence = z.infer<typeof eventOccurrence>
export type Replacement = z.infer<typeof replacement>
export type EventCommand = z.infer<typeof eventCommand>
export type CalendarPage = z.infer<typeof calendarPage>
