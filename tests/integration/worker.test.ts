import { groceryExport, saved, summary } from '../../src/contracts/groceries'
import { randomUUID } from 'node:crypto'
import { worker, setup, migrations } from '../worker'
import { expect, it } from 'vitest'
import { apiError } from '../../src/contracts/health'
it('boots from empty D1 and rejects invalid versions', async ({ onTestFinished }) => {
  const mf = worker()
  onTestFinished(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  for (const sql of migrations) await db.prepare(sql).run()
  await expect(
    db.prepare("INSERT INTO households(id,name,version) VALUES('x','test',0)").run(),
  ).rejects.toThrow(/CHECK/)
  const response = await mf.dispatchFetch('http://localhost/api/health')
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toEqual({ status: 'ready' })
})
it('fails safely until upgraded and preserves existing households', async ({ onTestFinished }) => {
  const mf = worker()
  onTestFinished(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  await db.prepare(migrations[0]!).run()
  await db
    .prepare('INSERT INTO households(id,name,version) VALUES(?,?,?)')
    .bind('one', 'Test 家', 3)
    .run()
  const before = await mf.dispatchFetch('http://localhost/api/health')
  expect(before.status).toBe(503)
  expect(apiError.parse(await before.json()).error).toEqual({
    code: 'unavailable',
    message: 'Service unavailable.',
    requestId: expect.any(String),
  })
  for (const sql of migrations.slice(1)) await db.prepare(sql).run()
  expect(await db.prepare('SELECT id,name,version,time_zone FROM households').first()).toEqual({
    id: 'one',
    name: 'Test 家',
    version: 3,
    time_zone: 'America/Chicago',
  })
  const after = await mf.dispatchFetch('http://localhost/api/health')
  expect(await after.json()).toEqual({ status: 'ready' })
})

const milk = { name: '牛奶 Milk', quantity: '1½', unit: 'L', category: 'Dairy', notes: 'Test note' }
it('excludes demo login and enforces session, origin, CSRF, scope and revocation', async ({
  onTestFinished,
}) => {
  const { db, mf, origin, client } = await setup(onTestFinished)
  expect((await mf.dispatchFetch(origin + '/api/local/session', { method: 'POST' })).status).toBe(
    404,
  )
  expect((await mf.dispatchFetch(origin + '/api/groceries')).status).toBe(401)
  const a = await client('a'),
    other = await client('b', 'away'),
    wall = await client('wall', 'home', true)
  const listId = await a.create('lists', { name: 'Market' })
  const id = await a.create('items', { ...milk, listId })
  const path = 'groceries/items/' + id
  const rejected: Record<string, string>[] = [
    { 'X-CSRF-Token': '' },
    { origin: 'https://other.test' },
  ]
  for (const headers of rejected) {
    expect(
      (await a.request(path, 'PATCH', { checked: true }, 1, randomUUID(), headers)).status,
    ).toBe(403)
  }
  expect((await other.board()).lists).toHaveLength(0)
  expect((await other.request(path, 'PATCH', { checked: true }, 1)).status).toBe(404)
  expect((await other.request('groceries/items', 'POST', { ...milk, listId })).status).toBe(404)
  expect((await wall.board()).items[0]?.notes).toBe('')
  expect((await wall.request('groceries/export')).status).toBe(403)
  expect((await wall.request(path, 'PATCH', { name: 'Edit' }, 1)).status).toBe(403)
  expect((await wall.request(path, 'DELETE', undefined, 1)).status).toBe(403)
  expect((await wall.request(path, 'PATCH', { checked: true }, 1)).status).toBe(200)
  expect((await wall.request('auth/revoke-displays', 'POST')).status).toBe(403)
  await a.request('auth/revoke-displays', 'POST')
  expect((await wall.request('groceries/summary')).status).toBe(401)
  await db.prepare("UPDATE memberships SET active=0 WHERE id='b'").run()
  expect((await other.request('groceries')).status).toBe(401)
  await db.prepare("UPDATE sessions SET idle_until=0 WHERE member_id='a'").run()
  expect((await a.request('groceries')).status).toBe(401)
})
it('accepts concurrent adds exactly once and guards both parent revisions on moves', async ({
  onTestFinished,
}) => {
  const { client, db } = await setup(onTestFinished)
  const a = await client('a'),
    b = await client('b'),
    foreign = await client('other', 'away')
  const listId = await a.create('lists', { name: 'Market' }),
    target = await b.create('lists', { name: 'Store' })
  const key = randomUUID()
  const add = () => a.request('groceries/items', 'POST', { ...milk, listId }, undefined, key)
  const [first, retry] = await Promise.all([
    add(),
    add(),
    b.create('items', { ...milk, name: 'Bread', listId }),
  ])
  expect([first.status, retry.status].sort()).toEqual([200, 201])
  const { id } = saved.parse(await first.json())
  expect(saved.parse(await retry.json()).id).toBe(id)
  expect(
    (await a.request('groceries/items', 'POST', { ...milk, name: 'Eggs', listId }, undefined, key))
      .status,
  ).toBe(409)
  const board = await a.board()
  expect(board.items).toHaveLength(2)
  expect(board.lists.find((l) => l.id === listId)?.version).toBe(3)
  const path = 'groceries/items/' + id
  const away = await foreign.create('lists', { name: 'Other' })
  expect((await a.request(path, 'PATCH', { listId: away }, 1)).status).toBe(404)
  await expect(
    db.prepare('UPDATE grocery_items SET list_id=? WHERE id=?').bind(away, id).run(),
  ).rejects.toThrow(/FOREIGN KEY/)
  expect((await b.request(path, 'PATCH', { listId: target }, 1)).status).toBe(200)
  expect((await a.request(path, 'PATCH', { quantity: '7' }, 1)).status).toBe(412)
  expect((await a.request(path, 'PATCH', { quantity: '7' })).status).toBe(428)
  expect((await a.request(path, 'PATCH', { household: 'other' }, 2)).status).toBe(422)
  expect((await a.request('groceries/lists/' + listId, 'DELETE', undefined, 3)).status).toBe(412)
  expect((await a.request('groceries/lists/' + target, 'DELETE', undefined, 1)).status).toBe(412)
  expect((await a.request('groceries/lists/' + listId, 'DELETE', undefined, 4)).status).toBe(200)
  expect((await a.board()).items).toMatchObject([{ id, listId: target, version: 2 }])
  const counts = summary.parse(await (await a.request('groceries/summary')).json())
  expect(counts.lists).toEqual([{ id: target, name: 'Store', remaining: 1 }])
  expect((await a.request(path, 'DELETE', undefined, 2)).status).toBe(200)
  expect((await a.board()).items).toEqual([])
  const response = await b.request('groceries/export')
  expect(response.headers.get('Cache-Control')).toContain('no-store')
  const exported = groceryExport.parse(JSON.parse(await response.text()))
  expect(exported.items.find((i) => i.id === id)).toMatchObject({
    ...milk,
    archivedAt: expect.any(String),
  })
  expect(exported.lists).toHaveLength(2)
  // Restore to a distinct empty household. This fixture is never a public import endpoint.
  await db.prepare("INSERT INTO households(id,name) VALUES('restored','Restored')").run()
  await db.batch([
    ...exported.lists.map((l) =>
      db
        .prepare(
          `INSERT INTO grocery_lists
      (household_id,id,name,version,created_at,updated_at,archived_at,archived_by)
      VALUES ('restored',?,?,?,?,?,?,?)`,
        )
        .bind(l.id, l.name, l.version, l.createdAt, l.updatedAt, l.archivedAt, l.archivedBy),
    ),
    ...exported.items.map((i) =>
      db
        .prepare(
          `INSERT INTO grocery_items
      (household_id,id,name,list_id,version,created_at,updated_at,archived_at,archived_by,quantity,unit,category,notes,checked_at,checked_by)
      VALUES ('restored',?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        )
        .bind(
          i.id,
          i.name,
          i.listId,
          i.version,
          i.createdAt,
          i.updatedAt,
          i.archivedAt,
          i.archivedBy,
          i.quantity,
          i.unit,
          i.category,
          i.notes,
          i.checkedAt,
          i.checkedBy,
        ),
    ),
  ])
  const restored = await client('reader', 'restored')
  const copy = groceryExport.parse(await (await restored.request('groceries/export')).json())
  expect(copy).toEqual({ ...exported, exportedAt: copy.exportedAt })
  expect(await restored.board()).toEqual(await b.board())
})

it('rolls back the receipt and parent change on database failure', async ({ onTestFinished }) => {
  const { db, client } = await setup(onTestFinished)
  const a = await client('adult')
  const listId = await a.create('lists', { name: 'Test' })
  await db
    .prepare(
      "CREATE TRIGGER fail_insert BEFORE INSERT ON grocery_items BEGIN SELECT RAISE(ABORT,'fixture failure'); END",
    )
    .run()
  const key = randomUUID()
  const add = () => a.request('groceries/items', 'POST', { name: 'Rice', listId }, undefined, key)
  const failed = await add()
  expect(failed.status).toBe(503)
  expect(await failed.text()).not.toContain('fixture failure')
  expect((await a.board()).lists[0]?.version).toBe(1)
  expect(
    await db
      .prepare('SELECT request_key FROM grocery_operations WHERE request_key=?')
      .bind(key)
      .first(),
  ).toBeNull()
  await db.prepare('DROP TRIGGER fail_insert').run()
  expect((await add()).status).toBe(201)
  expect((await a.board()).items).toHaveLength(1)
})
it('rejects oversized, expired, revoked and mismatched session requests', async ({
  onTestFinished,
}) => {
  const { db, client } = await setup(onTestFinished)
  const a = await client('a')
  expect((await a.request('groceries/lists', 'POST', { name: 'x'.repeat(17000) })).status).toBe(413)
  expect(
    (
      await a.request('groceries', 'GET', undefined, undefined, randomUUID(), {
        'X-Session': 'other',
      })
    ).status,
  ).toBe(401)
  const b = await client('b')
  await db.prepare("UPDATE sessions SET expires_at=0 WHERE member_id='b'").run()
  expect((await b.request('groceries/export')).status).toBe(401)
  expect((await a.request('auth/logout', 'POST')).status).toBe(204)
  expect((await a.request('groceries')).status).toBe(401)
})
