import { z } from 'zod'
import {
  dateOnly,
  occurrenceSchema,
  taskHistory,
  taskPage,
  taskSchema,
  type Occurrence,
  type Task,
} from '../../contracts/tasks'
import { daysBetween, householdDate, shiftDate, slotsIn } from '../../domain/task-dates'
import { Problem, adult, type RequestContext } from '../http'

export const invalid = () => new Problem(422, 'invalid_input', 'Check the task details and dates.')
export const taskColumns = `id,title,notes,assignee_id AS assigneeId,category,priority,due_date AS dueDate,
 recurrence,step,until_date AS untilDate,stop_before AS stopBefore,archived_at AS archivedAt,version`
const instanceSchema = z.object({
  taskId: z.string(),
  slot: z.string(),
  movedTo: dateOnly.nullable(),
  state: occurrenceSchema.shape.state,
  version: z.number(),
})
type Instance = z.infer<typeof instanceSchema>
const inside = (date: string | null, from: string, to: string) =>
  !date || (date >= from && date < to)

async function projection(c: RequestContext, todayOnly = false) {
  const { household } = c.var.actor
  const db = c.env.DB
  const row = await db
    .prepare('SELECT time_zone FROM households WHERE id=?')
    .bind(household)
    .first<{ time_zone: string }>()
  if (!row) throw invalid()
  const today = householdDate(new Date(), row.time_zone)
  const from = todayOnly ? today : (c.req.query('from') ?? shiftDate(today, -14))
  if (!dateOnly.safeParse(from).success) throw invalid()
  const to = todayOnly ? shiftDate(today, 1) : (c.req.query('to') ?? shiftDate(from, 42))
  if (!dateOnly.safeParse(to).success || from >= to || daysBetween(from, to) > 42) throw invalid()
  return projectTasks(db, c.var.actor, today, from, to)
}

export async function projectTasks(
  db: D1Database,
  actor: RequestContext['var']['actor'],
  today: string,
  from: string,
  to: string,
) {
  const { household, kind } = actor
  const [definitions, exceptions, members, bounds] = await db.batch([
    db
      .prepare(
        `SELECT ${taskColumns} FROM tasks WHERE household_id=? AND (archived_at IS NULL
   OR EXISTS(SELECT 1 FROM task_instances i WHERE i.household_id=tasks.household_id AND i.task_id=tasks.id AND i.state='completed'))`,
      )
      .bind(household),
    db
      .prepare(
        `SELECT task_id AS taskId,slot,moved_to AS movedTo,state,version
   FROM task_instances WHERE household_id=? AND (slot='once' OR slot>=? AND slot<? OR moved_to>=? AND moved_to<?)`,
      )
      .bind(household, from, to, from, to),
    db
      .prepare(
        'SELECT id,display_name AS name,active FROM memberships WHERE household_id=? ORDER BY display_name,id',
      )
      .bind(household),
    db
      .prepare(
        `SELECT min(due_date) AS earliest,
   max(CASE WHEN recurrence IS NOT NULL THEN coalesce(stop_before,until_date,'9999-12-31') ELSE due_date END) AS latest,
   (SELECT min(moved_to) FROM task_instances WHERE household_id=?) AS movedFirst,
   (SELECT max(moved_to) FROM task_instances WHERE household_id=?) AS movedLast
   FROM tasks WHERE household_id=? AND archived_at IS NULL`,
      )
      .bind(household, household, household),
  ])
  const grouped = new Map<string, Map<string, Instance>>()
  for (const row of exceptions?.results ?? []) {
    const entry = instanceSchema.parse(row)
    const slots = grouped.get(entry.taskId) ?? new Map()
    slots.set(entry.slot, entry)
    grouped.set(entry.taskId, slots)
  }
  const occurrences: Occurrence[] = []
  for (const raw of definitions?.results ?? []) {
    const task = taskSchema.parse(raw)
    if (kind === 'display') task.notes = ''
    project(task, grouped.get(task.id) ?? new Map(), from, to, occurrences)
  }
  const limits = z.record(z.string(), z.unknown()).parse(bounds?.results[0])
  return taskPage.parse({
    today,
    from,
    to,
    members: members?.results,
    occurrences,
    moreBefore: [limits?.earliest, limits?.movedFirst].some(
      (value) => typeof value === 'string' && value < from,
    ),
    moreAfter: [limits?.latest, limits?.movedLast].some(
      (value) => typeof value === 'string' && value >= to,
    ),
  })
}
export async function readTasks(c: RequestContext) {
  return c.json(await projection(c))
}
export async function taskSummary(c: RequestContext) {
  const page = await projection(c, true)
  return c.json({
    dueToday: page.occurrences.filter((row) => row.state === 'open' && row.date === page.today)
      .length,
    undated: page.occurrences.filter((row) => row.state === 'open' && row.date === null).length,
  })
}

function project(
  task: Task,
  sparse: Map<string, Instance>,
  from: string,
  to: string,
  result: Occurrence[],
) {
  const keys = new Set(task.archivedAt ? [] : task.recurrence ? slotsIn(task, from, to) : ['once'])
  for (const [slot, instance] of sparse) {
    if (!task.archivedAt || instance.state === 'completed') keys.add(slot)
  }
  for (const slot of keys) {
    const instance = sparse.get(slot)
    const date = instance?.movedTo ?? (slot === 'once' ? task.dueDate : slot)
    if (inside(date, from, to))
      result.push({
        task,
        slot,
        date,
        version: instance?.version ?? 0,
        state: instance?.state ?? 'open',
      })
  }
}

export async function readHistory(c: RequestContext) {
  adult(c.var.actor)
  const before = c.req.query('before')
  const cursor = before === undefined ? Number.MAX_SAFE_INTEGER : Number(before)
  if (!Number.isSafeInteger(cursor) || cursor <= 0) throw invalid()
  const rows = await c.env.DB.prepare(
    `SELECT sequence,task_id AS taskId,slot,action,actor,title,due_date AS date,happened_at AS at
 FROM task_actions WHERE household_id=? AND sequence<? ORDER BY sequence DESC LIMIT 51`,
  )
    .bind(c.var.actor.household, cursor)
    .all()
  const events = rows.results.slice(0, 50)
  return c.json(
    taskHistory.parse({ events, next: rows.results.length > 50 ? events[49]?.sequence : null }),
  )
}
