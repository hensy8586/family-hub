import { z } from 'zod'
import { createItem, itemPatch, listInput, type Patch } from '../../contracts/groceries'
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
import { activeSession } from '../session'

type Value = string | number | null
type Resource = 'lists' | 'items'
const invalid = () => new Problem(422, 'invalid_input', 'Check the submitted fields.')
const activeList =
  'SELECT id FROM grocery_lists WHERE household_id=? AND id=? AND archived_at IS NULL'
const receipt = 'EXISTS (SELECT 1 FROM grocery_operations WHERE attempt=?)'

function expectedVersion(header?: string) {
  const match = /^"([1-9]\d*)"$/.exec(header ?? '')
  if (!match || !Number.isSafeInteger(Number(match[1])))
    throw new Problem(428, 'precondition', 'Refresh before editing.')
  return Number(match[1])
}
async function fields(c: RequestContext, resource: Resource): Promise<Patch> {
  if (c.req.method === 'DELETE') return {}
  const body = await readJson(c)
  const input = resource === 'lists' ? listInput : c.req.method === 'POST' ? createItem : itemPatch
  const result = input.safeParse(body)
  if (!result.success) throw invalid()
  return result.data
}

export async function write(c: RequestContext, resource: Resource) {
  const actor = c.var.actor
  const h = actor.household
  const principal = actor.kind === 'display' ? 'display:' + actor.id : 'member:' + actor.member
  const create = c.req.method === 'POST'
  const remove = c.req.method === 'DELETE'
  const list = resource === 'lists'
  if (list || remove) adult(actor)
  const id = create ? crypto.randomUUID() : c.req.param('id')
  if (!id || !z.uuid().safeParse(id).success) return missing()
  const version = create ? 0 : expectedVersion(c.req.header('If-Match'))
  const key = c.req.header('Idempotency-Key')
  if (!key || !/^[a-zA-Z0-9_-]{16,100}$/.test(key)) throw invalid()
  const patch = await fields(c, resource)
  if (
    actor.kind === 'display' &&
    (create ? patch.notes !== '' : Object.keys(patch).some((k) => k !== 'checked'))
  )
    return denied()
  const fingerprint = await digest(
    JSON.stringify([resource, c.req.method, create ? null : id, version, patch]),
  )
  const db = c.env.DB
  const attempt = crypto.randomUUID()
  const now = new Date().toISOString()
  const table = list ? 'grocery_lists' : 'grocery_items'
  const guards = [
    `EXISTS (SELECT 1 ${activeSession} AND s.id=? AND s.household_id=? AND s.kind=? AND s.member_id=?)`,
  ]
  const values: Value[] = [actor.id, h, actor.kind, actor.member]
  if (!create) {
    guards.push(`EXISTS (SELECT 1 FROM ${table} WHERE household_id=? AND id=? AND version=? AND archived_at IS NULL
 ${list ? '' : 'AND list_id IN (SELECT id FROM grocery_lists WHERE household_id=? AND archived_at IS NULL)'})`)
    values.push(h, id, version)
    if (!list) values.push(h)
  }
  if (patch.listId) {
    guards.push(`EXISTS (${activeList})`)
    values.push(h, patch.listId)
  }
  // Only a freshly admitted attempt can authorize effects in this atomic batch.
  const statements = [
    db
      .prepare(
        `INSERT INTO grocery_operations
 (household_id,principal,request_key,fingerprint,attempt,result_id,result_version,expires_at)
 SELECT ?,?,?,?,?,?,?,unixepoch()+86400 WHERE ${guards.join(' AND ')}
 ON CONFLICT(household_id,principal,request_key) DO NOTHING`,
      )
      .bind(h, principal, key, fingerprint, attempt, id, version + 1, ...values),
  ]
  if (!list) {
    // Bump both parent revisions before changing the source list reference.
    statements.push(
      db
        .prepare(
          `UPDATE grocery_lists SET version=version+1,updated_at=?
 WHERE household_id=? AND id IN (?,(SELECT list_id FROM grocery_items WHERE household_id=? AND id=?)) AND ${receipt}`,
        )
        .bind(now, h, patch.listId ?? null, h, id, attempt),
    )
  }
  if (create) {
    const columns = list ? 'name' : 'name,list_id,quantity,unit,category,notes'
    const data = list
      ? [patch.name]
      : [patch.name, patch.listId, patch.quantity, patch.unit, patch.category, patch.notes]
    statements.push(
      db
        .prepare(
          `INSERT INTO ${table} (household_id,id,created_at,updated_at,${columns})
 SELECT ?,?,?,?,${data.map(() => '?').join(',')} WHERE ${receipt}`,
        )
        .bind(h, id, now, now, ...data, attempt),
    )
  } else {
    const assignments = ['updated_at=?', 'version=version+1']
    const args: Value[] = [now]
    for (const field of ['name', 'listId', 'quantity', 'unit', 'category', 'notes'] as const) {
      const value = patch[field]
      if (value !== undefined) {
        assignments.push((field === 'listId' ? 'list_id' : field) + '=?')
        args.push(value)
      }
    }
    if (patch.checked !== undefined) {
      assignments.push('checked_at=?', 'checked_by=?')
      args.push(patch.checked ? now : null, patch.checked ? principal : null)
    }
    if (remove) {
      assignments.push('archived_at=?', 'archived_by=?')
      args.push(now, principal)
    }
    statements.push(
      db
        .prepare(
          `UPDATE ${table} SET ${assignments.join(',')} WHERE household_id=? AND id=? AND ${receipt}`,
        )
        .bind(...args, h, id, attempt),
    )
  }
  statements.push(
    db
      .prepare(
        `SELECT fingerprint,attempt,result_id AS id,result_version AS version,expires_at<=unixepoch() AS expired
 FROM grocery_operations WHERE household_id=? AND principal=? AND request_key=? AND EXISTS(SELECT 1 ${activeSession} AND s.id=?)`,
      )
      .bind(h, principal, key, actor.id),
  )
  const results = await db.batch<{
    fingerprint: string
    attempt: string
    expired: number
    id: string
    version: number
  }>(statements)
  const result = results[results.length - 1]?.results[0]
  if (!result) {
    if (!(await db.prepare(`SELECT 1 ${activeSession} AND s.id=?`).bind(actor.id).first()))
      return signedOut()
    if (patch.listId && !(await db.prepare(activeList).bind(h, patch.listId).first()))
      return missing()
    if (
      !create &&
      (await db
        .prepare(
          `SELECT 1 FROM ${table} WHERE household_id=? AND id=? AND archived_at IS NULL
 ${list ? '' : 'AND list_id IN (SELECT id FROM grocery_lists WHERE household_id=? AND archived_at IS NULL)'}`,
        )
        .bind(...(list ? [h, id] : [h, id, h]))
        .first())
    )
      throw new Problem(
        412,
        'stale_version',
        'Changed on another device. Review the latest version.',
      )
    return missing()
  }
  if (result.fingerprint !== fingerprint || result.expired)
    throw new Problem(409, 'key_reused', 'Review the list before saving again.')
  const replayed = result.attempt !== attempt
  c.header('ETag', `"${result.version}"`)
  return c.json(
    { id: result.id, version: result.version, replayed },
    create && !replayed ? 201 : 200,
  )
}
