import { z } from 'zod'
import { calendarPage, eventRecord, replacement, upcomingCalendar } from '../../contracts/calendar'
import { dateOnly } from '../../contracts/tasks'
import { projectEvent } from '../../domain/calendar-time'
import { daysBetween, householdDate, shiftDate } from '../../domain/task-dates'
import { Problem, type RequestContext } from '../http'
import { projectTasks } from '../tasks/read'

export const invalidCalendar = (message = 'Check the event details and dates.') =>
  new Problem(422, 'invalid_input', message)
export const columns = 'id,version,stop_before AS stopBefore,payload'
const rowSchema = z.object({
  id: z.string(),
  version: z.number(),
  stopBefore: dateOnly.nullable(),
  payload: z.string(),
})
export function decodeEvent(raw: unknown) {
  const { payload, ...record } = rowSchema.parse(raw)
  return eventRecord.parse({ ...record, event: JSON.parse(payload) })
}
const exceptionRow = z.object({
  eventId: z.string(),
  slot: z.string(),
  version: z.number(),
  replacement: z.string().nullable(),
})

async function readEvents(c: RequestContext, from: string, to: string, zone: string) {
  const { DB } = c.env
  const { household, kind } = c.var.actor
  const [rows, exceptions] = await DB.batch([
    DB.prepare(
      `SELECT ${columns} FROM calendar_events WHERE household_id=? AND archived_at IS NULL`,
    ).bind(household),
    DB.prepare(
      `SELECT x.event_id AS eventId,x.slot,x.version,x.replacement FROM calendar_exceptions x
 JOIN calendar_events e ON e.household_id=x.household_id AND e.id=x.event_id
 WHERE x.household_id=? AND e.archived_at IS NULL`,
    ).bind(household),
  ])
  const byEvent = new Map<string, Parameters<typeof projectEvent>[1]>()
  for (const raw of exceptions?.results ?? []) {
    const item = exceptionRow.parse(raw)
    const replaced =
      item.replacement === null ? null : replacement.parse(JSON.parse(item.replacement))
    if (replaced && kind === 'display') replaced.description = ''
    const list = byEvent.get(item.eventId) ?? []
    list.push({ slot: item.slot, version: item.version, replacement: replaced })
    byEvent.set(item.eventId, list)
  }
  return (rows?.results ?? [])
    .flatMap((raw) => {
      const event = decodeEvent(raw)
      if (kind === 'display') event.event.description = ''
      return projectEvent(event, byEvent.get(event.id) ?? [], from, to, zone)
    })
    .sort(
      (a, b) =>
        a.firstDay.localeCompare(b.firstDay) ||
        (a.span.kind === 'timed' ? a.span.startUtc : '').localeCompare(
          b.span.kind === 'timed' ? b.span.startUtc : '',
        ) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id) ||
        a.slot.localeCompare(b.slot),
    )
}

export async function readCalendar(c: RequestContext, importantOnly = false) {
  const zone = await c.env.DB.prepare('SELECT time_zone FROM households WHERE id=?')
    .bind(c.var.actor.household)
    .first<string>('time_zone')
  if (!zone) throw invalidCalendar()
  const today = householdDate(new Date(), zone)
  const from = importantOnly ? today : (c.req.query('from') ?? today)
  if (!dateOnly.safeParse(from).success) throw invalidCalendar()
  const to = importantOnly ? shiftDate(today, 28) : (c.req.query('to') ?? shiftDate(from, 7))
  if (!dateOnly.safeParse(to).success || from >= to || daysBetween(from, to) > 42)
    throw invalidCalendar()
  if (importantOnly) {
    const events = await readEvents(c, from, to, zone)
    return c.json(
      upcomingCalendar.parse({
        today,
        zone,
        events: events
          .filter(
            (event) =>
              event.important || event.category === 'Birthday' || event.category === 'Anniversary',
          )
          .slice(0, 4),
      }),
    )
  }
  const [events, tasks] = await Promise.all([
    readEvents(c, from, to, zone),
    projectTasks(c.env.DB, c.var.actor, today, from, to),
  ])
  return c.json(
    calendarPage.parse({
      today,
      zone,
      from,
      to,
      events,
      tasks: tasks.occurrences.flatMap((item) =>
        !item.date || item.state === 'skipped' || item.task.archivedAt
          ? []
          : [
              {
                taskId: item.task.id,
                slot: item.slot,
                date: item.date,
                title: item.task.title,
                completed: item.state === 'completed',
              },
            ],
      ),
    }),
  )
}
