import { eventCommand, type EventPayload } from '../../contracts/calendar'
import { resolveEvent, resolveSpan, validEventSlot } from '../../domain/calendar-time'
import { adult, digest, missing, Problem, readJson, signedOut, type RequestContext } from '../http'
import { activeSession } from '../session'
import { columns, decodeEvent, invalidCalendar } from './read'

const admitted = 'EXISTS(SELECT 1 FROM calendar_operations WHERE attempt=?)'
const stale = () =>
  new Problem(412, 'stale_version', 'Someone changed this event. Refresh and review your changes.')
const splitConflict = () =>
  new Problem(
    409,
    'split_conflict',
    'A later occurrence already has an exception. Choose a split after that occurrence.',
  )
function versionOf(value: string | undefined) {
  const match = /^"([1-9]\d*)"$/.exec(value ?? '')
  if (!match || !Number.isSafeInteger(Number(match[1])))
    throw new Problem(428, 'precondition', 'Refresh before editing.')
  return Number(match[1])
}
function validate<T>(callback: () => T) {
  try {
    return callback()
  } catch (error) {
    if (error instanceof RangeError)
      throw invalidCalendar(
        error.message.startsWith('Invalid time zone')
          ? 'Enter a valid IANA time zone.'
          : error.message,
      )
    throw error
  }
}

export async function writeCalendar(c: RequestContext) {
  const actor = c.var.actor
  adult(actor)
  const parsed = eventCommand.safeParse(await readJson(c))
  if (!parsed.success) throw invalidCalendar()
  const command = parsed.data
  const create = command.type === 'create'
  const version = create ? 0 : versionOf(c.req.header('If-Match'))
  const key = c.req.header('Idempotency-Key')
  if (!key || !/^[a-zA-Z0-9_-]{16,100}$/.test(key)) throw invalidCalendar()
  const db = c.env.DB
  const h = actor.household
  const fingerprint = await digest(JSON.stringify([version, command]))
  const attempt = crypto.randomUUID()
  const lookup = db
    .prepare(
      `SELECT result_id AS id,fingerprint,expires_at<=unixepoch() AS expired
 FROM calendar_operations WHERE household_id=? AND principal=? AND request_key=?
 AND EXISTS(SELECT 1 ${activeSession} AND s.id=?)`,
    )
    .bind(h, actor.member, key, actor.id)
  type Receipt = { id: string; fingerprint: string; expired: number }
  function reply(result: Receipt, replayed: boolean) {
    if (result.fingerprint !== fingerprint || result.expired)
      throw new Problem(409, 'key_reused', 'Review the event before trying again.')
    return c.json({ id: result.id, replayed }, create && !replayed ? 201 : 200)
  }
  const prior = await lookup.first<Receipt>()
  if (prior) return reply(prior, true)

  try {
    const id = create ? crypto.randomUUID() : command.id
    const resultId = command.type === 'split' ? crypto.randomUUID() : id
    const guards = [
      `EXISTS(SELECT 1 ${activeSession} AND s.id=? AND s.household_id=? AND s.member_id=? AND s.kind='adult')`,
    ]
    const values: (string | number)[] = [actor.id, h, actor.member]
    const writes: D1PreparedStatement[] = []
    const insert = (event: EventPayload, stop: string | null) =>
      db
        .prepare(
          `INSERT INTO calendar_events(household_id,id,payload,stop_before)
 SELECT ?,?,?,? WHERE ${admitted}`,
        )
        .bind(h, resultId, JSON.stringify(event), stop, attempt)
    if (create)
      writes.push(
        insert(
          validate(() => resolveEvent(command.event)),
          null,
        ),
      )
    else {
      const raw = await db
        .prepare(
          `SELECT ${columns} FROM calendar_events WHERE household_id=? AND id=? AND archived_at IS NULL`,
        )
        .bind(h, id)
        .first()
      if (!raw) return missing()
      const current = decodeEvent(raw)
      if (current.version !== version) throw stale()
      guards.push(
        'EXISTS(SELECT 1 FROM calendar_events WHERE household_id=? AND id=? AND version=? AND archived_at IS NULL)',
      )
      values.push(h, id, version)
      if (command.type === 'edit') {
        const event = validate(() => resolveEvent(command.event))
        if (
          current.event.repeat &&
          (JSON.stringify(event.span) !== JSON.stringify(current.event.span) ||
            JSON.stringify(event.repeat) !== JSON.stringify(current.event.repeat))
        )
          throw invalidCalendar('Use “This and following” to change a recurring schedule.')
        writes.push(
          db
            .prepare(
              `UPDATE calendar_events SET payload=?,version=version+1 WHERE household_id=? AND id=? AND ${admitted}`,
            )
            .bind(JSON.stringify(event), h, id, attempt),
        )
      }
      if (command.type === 'archive')
        writes.push(
          db
            .prepare(
              `UPDATE calendar_events SET archived_at=?,version=version+1 WHERE household_id=? AND id=? AND ${admitted}`,
            )
            .bind(new Date().toISOString(), h, id, attempt),
        )
      if (command.type === 'split') {
        if (!current.event.repeat || !validEventSlot(current, command.slot)) return missing()
        const date = command.slot.slice(0, 10)
        const event = validate(() => resolveEvent(command.event))
        const start = event.span.start.slice(0, 10)
        if (start < date || (current.stopBefore && start >= current.stopBefore))
          throw invalidCalendar('Start the new schedule on or after the selected slot.')
        const touched =
          'SELECT 1 FROM calendar_exceptions WHERE household_id=? AND event_id=? AND slot>=?'
        if (await db.prepare(touched).bind(h, id, date).first()) throw splitConflict()
        guards.push(`NOT EXISTS(${touched})`)
        values.push(h, id, date)
        writes.push(
          db
            .prepare(
              `UPDATE calendar_events SET stop_before=?,version=version+1
 WHERE household_id=? AND id=? AND ${admitted}`,
            )
            .bind(date, h, id, attempt),
          insert(event, current.stopBefore),
        )
      }
      if (command.type === 'exception') {
        if (!current.event.repeat || !validEventSlot(current, command.slot)) return missing()
        const change = command.replacement
        const effective = change
          ? { ...change, span: validate(() => resolveSpan(change.span)) }
          : null
        guards.push(
          'coalesce((SELECT version FROM calendar_exceptions WHERE household_id=? AND event_id=? AND slot=?),0)=?',
        )
        values.push(h, id, command.slot, command.revision)
        writes.push(
          db
            .prepare(
              `INSERT INTO calendar_exceptions(household_id,event_id,slot,replacement,version)
 SELECT ?,?,?,?,? WHERE ${admitted} ON CONFLICT(household_id,event_id,slot) DO UPDATE SET
 replacement=excluded.replacement,version=excluded.version`,
            )
            .bind(
              h,
              id,
              command.slot,
              effective ? JSON.stringify(effective) : null,
              command.revision + 1,
              attempt,
            ),
        )
      }
    }
    const results = await db.batch<Receipt>([
      db
        .prepare(
          `INSERT INTO calendar_operations(household_id,principal,request_key,fingerprint,attempt,result_id,expires_at)
 SELECT ?,?,?,?,?,?,unixepoch()+86400 WHERE ${guards.join(' AND ')}
 ON CONFLICT(household_id,principal,request_key) DO NOTHING`,
        )
        .bind(h, actor.member, key, fingerprint, attempt, resultId, ...values),
      ...writes,
      lookup,
    ])
    const result = results[results.length - 1]?.results[0]
    if (result) return reply(result, !results[0]?.meta.changes)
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
