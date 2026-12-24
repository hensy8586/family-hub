import { expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { setup, worker, migrations } from '../worker'
import {
  taskHistory,
  taskPage,
  taskSaved,
  type TaskDraft,
  type TaskCommand,
} from '../../src/contracts/tasks'

type Client = Awaited<ReturnType<Awaited<ReturnType<typeof setup>>['client']>>
const draft: TaskDraft = {
  title: 'Water plants',
  notes: 'Back porch',
  assigneeId: null,
  category: 'House',
  priority: 'normal',
  dueDate: null,
  recurrence: null,
  step: 1,
  untilDate: null,
}
const write = (client: Client, command: TaskCommand, version?: number, key?: string) =>
  client.request('tasks/changes', 'POST', command, version, key)
const view = async (client: Client, from = '2026-03-01', to = '2026-04-10') =>
  taskPage.parse(await (await client.request('tasks?from=' + from + '&to=' + to)).json())
async function create(client: Client, task: TaskDraft) {
  const response = await write(client, { type: 'create', task })
  expect(response.status).toBe(201)
  return taskSaved.parse(await response.json()).id
}
it('guards CRUD, assignments and transitions across signed-in profiles', async ({
  onTestFinished,
}) => {
  const { client, mf, origin } = await setup(onTestFinished)
  const alex = await client('Alex'),
    sam = await client('Sam'),
    foreign = await client('Other', 'away'),
    wall = await client('Kitchen', 'home', true)
  expect((await mf.dispatchFetch(origin + '/api/tasks')).status).toBe(401)
  expect(
    (await write(alex, { type: 'create', task: { ...draft, assigneeId: 'Other' } })).status,
  ).toBe(422)
  const id = await create(alex, { ...draft, assigneeId: 'Sam' })
  expect((await view(foreign)).occurrences).toEqual([])
  expect((await view(wall)).occurrences[0]?.task.notes).toBe('')
  expect((await write(foreign, { type: 'archive', id }, 1)).status).toBe(404)
  expect((await write(wall, { type: 'archive', id }, 1)).status).toBe(403)
  const complete = {
    type: 'occurrence',
    id,
    slot: 'once',
    change: { action: 'complete', version: 0 },
  } as const
  const key = randomUUID()
  const responses = await Promise.all([write(sam, complete, 1, key), write(sam, complete, 1, key)])
  expect(responses.map((r) => r.status).sort()).toEqual([200, 200])
  expect((await write(alex, complete, 1)).status).toBe(412)
  expect((await view(alex)).occurrences[0]?.state).toBe('completed')
  expect(
    (await write(wall, { ...complete, change: { action: 'reopen', version: 1 } }, 1)).status,
  ).toBe(403)
  expect(
    (await write(alex, { ...complete, change: { action: 'reopen', version: 1 } }, 1)).status,
  ).toBe(200)
  expect(
    (
      await write(
        sam,
        { type: 'edit', id, task: { ...draft, title: 'Water orchids', dueDate: '2026-03-08' } },
        1,
      )
    ).status,
  ).toBe(200)
  expect((await write(alex, { type: 'archive', id }, 1)).status).toBe(412)
  expect((await write(alex, { type: 'archive', id }, 2)).status).toBe(200)
  expect((await view(sam)).occurrences).toEqual([])
  const history = taskHistory.parse(await (await sam.request('tasks/history')).json())
  expect(history.events.map((e) => [e.action, e.actor, e.title])).toEqual([
    ['reopen', 'Alex', draft.title],
    ['complete', 'Sam', draft.title],
  ])
})
it('projects moves once and preserves old history across a series split', async ({
  onTestFinished,
}) => {
  const { client, db } = await setup(onTestFinished)
  const a = await client('Alex')
  const task = { ...draft, dueDate: '2026-03-01', recurrence: 'weekly' as const }
  const id = await create(a, task)
  const change = (
    slot: string,
    action: 'complete' | 'move' | 'skip' | 'restore',
    version = 0,
    date?: string,
  ) => write(a, { type: 'occurrence', id, slot, change: { action, version, date } }, 1)
  expect((await change('2026-03-01', 'complete')).status).toBe(200)
  expect((await change('2026-03-08', 'move', 0, '2026-04-02')).status).toBe(200)
  expect((await change('2026-03-15', 'skip')).status).toBe(200)
  expect((await view(a, '2026-04-01', '2026-04-03')).occurrences.map((o) => o.slot)).toEqual([
    '2026-03-08',
  ])
  expect((await view(a, '2026-03-07', '2026-03-09')).occurrences).toEqual([])
  expect((await change('2026-03-15', 'restore', 1)).status).toBe(200)
  const split = {
    type: 'split',
    id,
    slot: '2026-03-15',
    task: { ...task, dueDate: '2026-03-22', step: 2 },
  } as const
  expect((await write(a, split, 1)).status).toBe(409)
  expect((await write(a, { ...split, slot: '2026-03-22' }, 1)).status).toBe(200)
  const rows = (await view(a)).occurrences
  expect(rows.filter((o) => o.state === 'completed').map((o) => o.slot)).toEqual(['2026-03-01'])
  expect(
    rows
      .filter((o) => o.task.id === id)
      .map((o) => o.slot)
      .sort(),
  ).toEqual(['2026-03-01', '2026-03-08', '2026-03-15'])
  expect(rows.filter((o) => o.task.id !== id).map((o) => o.slot)).toEqual([
    '2026-03-22',
    '2026-04-05',
  ])
  expect((await write(a, { type: 'archive', id }, 2)).status).toBe(200)
  expect((await view(a)).occurrences.some((o) => o.state === 'completed')).toBe(true)
  expect((await db.prepare('SELECT count(*) AS n FROM task_actions').first())?.n).toBe(4)
})

it('serializes a split racing an occurrence write and keeps historical dates addressable', async ({
  onTestFinished,
}) => {
  const { client, db } = await setup(onTestFinished)
  const a = await client('Alex')
  const b = await client('Sam')
  const task = { ...draft, dueDate: '2024-02-29', recurrence: 'yearly' as const }
  const id = await create(a, task)
  const slot = '2028-02-29'
  const [split, complete] = await Promise.all([
    write(
      a,
      { type: 'split', id, slot, task: { ...task, dueDate: slot, title: 'Changed annual task' } },
      1,
    ),
    write(b, { type: 'occurrence', id, slot, change: { action: 'complete', version: 0 } }, 1),
  ])
  expect([split.status, complete.status].filter((s) => s === 200)).toHaveLength(1)
  const old = await view(a, '2024-02-28', '2024-03-01')
  expect(old.moreAfter).toBe(true)
  expect(old.occurrences.map((o) => o.slot)).toEqual(['2024-02-29'])
  const next = await view(a, '2028-02-28', '2028-03-01')
  expect(next.occurrences).toHaveLength(1)
  expect(next.occurrences[0]?.state).toBe(complete.ok ? 'completed' : 'open')
  expect((await db.prepare('SELECT count(*) AS n FROM task_actions').first())?.n).toBe(
    complete.ok ? 1 : 0,
  )
  expect((await a.request('tasks?from=invalid')).status).toBe(422)
  expect((await a.request('tasks?from=2026-01-01&to=2026-03-01')).status).toBe(422)
})

it('adds Tasks to a Phase 2 database without changing existing groceries', async ({
  onTestFinished,
}) => {
  const runtime = worker()
  onTestFinished(() => runtime.dispose())
  const db = await runtime.getD1Database('DB')
  const start = migrations.findIndex((sql) => sql.startsWith('CREATE TABLE tasks ('))
  expect(start).toBeGreaterThan(0)
  for (const sql of migrations.slice(0, start)) await db.prepare(sql).run()
  await db.prepare("INSERT INTO households(id,name) VALUES('home','Synthetic')").run()
  await db
    .prepare(
      "INSERT INTO grocery_lists(household_id,id,name,created_at,updated_at) VALUES('home','test','Pantry','t','t')",
    )
    .run()
  const before = await db.prepare('SELECT * FROM grocery_lists').first()
  for (const sql of migrations.slice(start)) await db.prepare(sql).run()
  expect(await db.prepare('SELECT * FROM grocery_lists').first()).toEqual(before)
  expect((await db.prepare('SELECT count(*) AS n FROM tasks').first())?.n).toBe(0)
})
