import { taskCommand, taskSchema, type TaskDraft } from '../../contracts/tasks'
import { isSlot } from '../../domain/task-dates'
import { activeSession } from '../session'
import {
  adult,
  denied,
  digest,
  missing,
  Problem,
  readJson,
  signedOut,
  type RequestContext,
} from '../http'
import { invalid, taskColumns } from './read'

const admitted = 'EXISTS(SELECT 1 FROM task_operations WHERE attempt=?)'
const stale = () =>
  new Problem(412, 'stale_version', 'Someone changed this task. Review the latest version.')
const splitConflict = () =>
  new Problem(
    409,
    'split_conflict',
    'This or a later occurrence already has changes. Choose a later unmodified occurrence.',
  )
function revision(header: string | undefined) {
  const match = /^"([1-9]\d*)"$/.exec(header ?? '')
  if (!match || !Number.isSafeInteger(Number(match[1])))
    throw new Problem(428, 'precondition', 'Refresh before editing.')
  return Number(match[1])
}
function values(task: TaskDraft) {
  return [
    task.title,
    task.notes,
    task.assigneeId,
    task.category,
    task.priority,
    task.dueDate,
    task.recurrence,
    task.step,
    task.untilDate,
  ]
}

export async function writeTask(c: RequestContext) {
  const actor = c.var.actor
  const parsed = taskCommand.safeParse(await readJson(c))
  if (!parsed.success) throw invalid()
  const command = parsed.data
  const create = command.type === 'create'
  if (command.type !== 'occurrence') adult(actor)
  else if (actor.kind === 'display' && command.change.action !== 'complete') denied()
  const version = create ? 0 : revision(c.req.header('If-Match'))
  const key = c.req.header('Idempotency-Key')
  if (!key || !/^[a-zA-Z0-9_-]{16,100}$/.test(key)) throw invalid()
  const h = actor.household
  const principal = actor.kind === 'display' ? 'display:' + actor.id : 'member:' + actor.member
  const fp = await digest(JSON.stringify([version, command]))
  const db = c.env.DB
  const lookup = db
    .prepare(
      `SELECT result_id AS id,fingerprint,expires_at<=unixepoch() AS expired FROM task_operations
 WHERE household_id=? AND principal=? AND request_key=? AND EXISTS(SELECT 1 ${activeSession} AND s.id=?)`,
    )
    .bind(h, principal, key, actor.id)
  type Receipt = { id: string; fingerprint: string; expired: number }
  const reply = (result: Receipt, replayed: boolean) => {
    if (result.fingerprint !== fp || result.expired)
      throw new Problem(409, 'key_reused', 'Review the task before trying again.')
    return c.json({ id: result.id, replayed }, create && !replayed ? 201 : 200)
  }
  const previous = await lookup.first<Receipt>()
  if (previous) return reply(previous, true)

  try {
    const id = create ? crypto.randomUUID() : command.id
    const resultId = command.type === 'split' ? crypto.randomUUID() : id
    const attempt = crypto.randomUUID()
    const guards = [
      `EXISTS(SELECT 1 ${activeSession} AND s.id=? AND s.household_id=? AND s.member_id=? AND s.kind=?)`,
    ]
    const args: (string | number | null)[] = [actor.id, h, actor.member, actor.kind]
    const writes: D1PreparedStatement[] = []
    const now = new Date().toISOString()
    const task = create
      ? null
      : await db
          .prepare(`SELECT ${taskColumns} FROM tasks WHERE household_id=? AND id=?`)
          .bind(h, id)
          .first()
    if (!create && !task) return missing()
    const current = task ? taskSchema.parse(task) : null
    if (current?.archivedAt) return missing()
    if (current) {
      if (current.version !== version) throw stale()
      guards.push(
        'EXISTS(SELECT 1 FROM tasks WHERE household_id=? AND id=? AND version=? AND archived_at IS NULL)',
      )
      args.push(h, id, version)
    }
    if (
      'task' in command &&
      command.task.assigneeId &&
      (create || command.type === 'split' || command.task.assigneeId !== current?.assigneeId)
    ) {
      guards.push('EXISTS(SELECT 1 FROM memberships WHERE household_id=? AND id=? AND active=1)')
      args.push(h, command.task.assigneeId)
      if (
        !(await db
          .prepare('SELECT 1 FROM memberships WHERE household_id=? AND id=? AND active=1')
          .bind(h, command.task.assigneeId)
          .first())
      )
        throw invalid()
    }

    function insert(draft: TaskDraft, stop: string | null) {
      writes.push(
        db
          .prepare(
            `INSERT INTO tasks (household_id,id,title,notes,assignee_id,category,priority,due_date,recurrence,step,until_date,stop_before)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE ${admitted}`,
          )
          .bind(h, resultId, ...values(draft), stop, attempt),
      )
    }
    if (create) insert(command.task, null)
    if (command.type === 'edit' && current) {
      const draft = command.task
      if (
        draft.recurrence !== current.recurrence ||
        draft.step !== current.step ||
        draft.untilDate !== current.untilDate ||
        (current.recurrence && draft.dueDate !== current.dueDate)
      )
        throw new Problem(
          422,
          'invalid_input',
          'Use “This and following” to change a repeating schedule.',
        )
      writes.push(
        db
          .prepare(
            `UPDATE tasks SET title=?,notes=?,assignee_id=?,category=?,priority=?,due_date=?,recurrence=?,step=?,until_date=?,version=version+1
 WHERE household_id=? AND id=? AND ${admitted}`,
          )
          .bind(...values(draft), h, id, attempt),
      )
    }
    if (command.type === 'archive')
      writes.push(
        db
          .prepare(
            `UPDATE tasks SET archived_at=?,version=version+1
 WHERE household_id=? AND id=? AND ${admitted}`,
          )
          .bind(now, h, id, attempt),
      )
    if (command.type === 'split' && current) {
      const { slot, task: draft } = command
      if (
        !current.recurrence ||
        !isSlot(current, slot) ||
        (current.stopBefore && slot >= current.stopBefore) ||
        !draft.recurrence ||
        !draft.dueDate ||
        draft.dueDate < slot ||
        (current.stopBefore && draft.dueDate >= current.stopBefore)
      )
        throw invalid()
      const touched = 'SELECT 1 FROM task_instances WHERE household_id=? AND task_id=? AND slot>=?'
      if (await db.prepare(touched).bind(h, id, slot).first()) throw splitConflict()
      guards.push(`NOT EXISTS(${touched})`)
      args.push(h, id, slot)
      writes.push(
        db
          .prepare(
            `UPDATE tasks SET stop_before=?,version=version+1 WHERE household_id=? AND id=? AND ${admitted}`,
          )
          .bind(slot, h, id, attempt),
      )
      insert(draft, current.stopBefore)
    }
    if (command.type === 'occurrence' && current) {
      const { slot, change } = command
      if (!isSlot(current, slot) || (current.stopBefore && slot >= current.stopBefore))
        return missing()
      const row = await db
        .prepare(
          'SELECT moved_to AS movedTo,state,version FROM task_instances WHERE household_id=? AND task_id=? AND slot=?',
        )
        .bind(h, id, slot)
        .first<{
          movedTo: string | null
          state: 'open' | 'completed' | 'skipped'
          version: number
        }>()
      if ((row?.version ?? 0) !== change.version) throw stale()
      const state = row?.state ?? 'open'
      const action = change.action
      const allowed =
        action === 'reopen'
          ? state === 'completed'
          : action === 'restore'
            ? state === 'skipped'
            : state === 'open'
      if (!allowed) throw stale()
      if (!current.recurrence && (action === 'move' || action === 'skip' || action === 'restore'))
        throw invalid()
      const next = action === 'complete' ? 'completed' : action === 'skip' ? 'skipped' : 'open'
      const moved = change.date ?? row?.movedTo ?? null
      guards.push(
        'coalesce((SELECT version FROM task_instances WHERE household_id=? AND task_id=? AND slot=?),0)=?',
      )
      args.push(h, id, slot, change.version)
      writes.push(
        db
          .prepare(
            `INSERT INTO task_instances(household_id,task_id,slot,moved_to,state,version)
 SELECT ?,?,?,?,?,? WHERE ${admitted} ON CONFLICT(household_id,task_id,slot) DO UPDATE SET
 moved_to=excluded.moved_to,state=excluded.state,version=excluded.version`,
          )
          .bind(h, id, slot, moved, next, change.version + 1, attempt),
        db
          .prepare(
            `INSERT INTO task_actions(household_id,task_id,slot,action,actor,title,due_date,happened_at)
 SELECT ?,?,?,?,?,?,?,? WHERE ${admitted}`,
          )
          .bind(
            h,
            id,
            slot,
            action,
            actor.name,
            current.title,
            moved ?? (slot === 'once' ? current.dueDate : slot),
            now,
            attempt,
          ),
      )
    }

    const results = await db.batch<Receipt>([
      db
        .prepare(
          `INSERT INTO task_operations(household_id,principal,request_key,fingerprint,attempt,result_id,expires_at)
 SELECT ?,?,?,?,?,?,unixepoch()+86400 WHERE ${guards.join(' AND ')}
 ON CONFLICT(household_id,principal,request_key) DO NOTHING`,
        )
        .bind(h, principal, key, fp, attempt, resultId, ...args),
      ...writes,
      lookup,
    ])
    const final = results[results.length - 1]?.results[0]
    if (final) return reply(final, !results[0]?.meta.changes)
    if (!(await db.prepare(`SELECT 1 ${activeSession} AND s.id=?`).bind(actor.id).first()))
      return signedOut()
    if (command.type === 'split') throw splitConflict()
    throw stale()
  } catch (error) {
    if (error instanceof Problem && [404, 409, 412].includes(error.status)) {
      const replay = await lookup.first<Receipt>()
      if (replay) return reply(replay, true)
    }
    throw error
  }
}
