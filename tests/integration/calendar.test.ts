import { expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { setup, worker, migrations } from '../worker'
import {
  calendarPage,
  eventSaved,
  type EventDraft,
  type EventCommand,
} from '../../src/contracts/calendar'
import { taskSaved, type TaskDraft, type TaskCommand } from '../../src/contracts/tasks'

type Client = Awaited<ReturnType<Awaited<ReturnType<typeof setup>>['client']>>
const draft: EventDraft = {
  title: 'Family visit',
  description: 'Notes',
  location: 'Home',
  category: 'Family',
  important: true,
  span: { kind: 'allDay', start: '2026-03-07', end: '2026-03-10' },
  repeat: null,
}
const write = (client: Client, command: EventCommand, version?: number, key?: string) =>
  client.request('calendar/changes', 'POST', command, version, key)
const read = async (client: Client, from = '2026-03-01', to = '2026-04-01') =>
  calendarPage.parse(await (await client.request('calendar?from=' + from + '&to=' + to)).json())
const task = (client: Client, command: TaskCommand, version?: number) =>
  client.request('tasks/changes', 'POST', command, version)

it('enforces household ownership, roles, revision checks and replay', async ({
  onTestFinished,
}) => {
  const { client, mf, origin } = await setup(onTestFinished)
  const a = await client('Alex'),
    b = await client('Sam'),
    wall = await client('Kitchen', 'home', true),
    outside = await client('Other', 'away')
  expect((await mf.dispatchFetch(origin + '/api/calendar')).status).toBe(401)
  const key = randomUUID()
  const first = await write(a, { type: 'create', event: draft }, undefined, key)
  expect(first.status).toBe(201)
  const { id } = eventSaved.parse(await first.json())
  expect(
    eventSaved.parse(
      await (await write(a, { type: 'create', event: draft }, undefined, key)).json(),
    ),
  ).toEqual({ id, replayed: true })
  expect((await write(outside, { type: 'archive', id }, 1)).status).toBe(404)
  expect((await write(wall, { type: 'archive', id }, 1)).status).toBe(403)
  expect((await read(wall)).events[0]?.description).toBe('')
  expect((await read(outside)).events).toEqual([])
  expect((await read(b, '2026-03-09', '2026-03-10')).events).toHaveLength(1)
  expect((await read(b, '2026-03-10', '2026-03-11')).events).toHaveLength(0)
  const edits = await Promise.all([
    write(b, { type: 'edit', id, event: { ...draft, title: 'Edited' } }, 1),
    write(a, { type: 'archive', id }, 1),
  ])
  expect(edits.map((r) => r.status).sort()).toEqual([200, 412])
  if (edits[0]?.ok) expect((await write(b, { type: 'archive', id }, 2)).status).toBe(200)
  expect((await read(a)).events).toEqual([])
  expect((await a.request('calendar?from=bad')).status).toBe(422)
  expect((await a.request('calendar?from=2026-03-01&to=2026-05-01')).status).toBe(422)
})
it('projects moved and canceled exceptions and bounds a split', async ({ onTestFinished }) => {
  const { client } = await setup(onTestFinished)
  const a = await client('Alex')
  const series: EventDraft = {
    ...draft,
    span: {
      kind: 'timed',
      start: '2026-03-01T09:00',
      end: '2026-03-01T10:00',
      zone: 'America/Chicago',
    },
    repeat: { frequency: 'weekly', step: 1, until: null },
  }
  const { id } = eventSaved.parse(await (await write(a, { type: 'create', event: series })).json())
  const moved = {
    ...draft,
    span: { kind: 'allDay' as const, start: '2026-04-04', end: '2026-04-05' },
  }
  expect(
    (
      await write(
        a,
        {
          type: 'exception',
          id,
          slot: '2026-03-08T09:00',
          revision: 0,
          replacement: {
            title: moved.title,
            important: true,
            description: '',
            location: '',
            category: 'Family',
            span: moved.span,
          },
        },
        1,
      )
    ).status,
  ).toBe(200)
  expect(
    (
      await write(
        a,
        { type: 'exception', id, slot: '2026-03-15T09:00', revision: 0, replacement: null },
        1,
      )
    ).status,
  ).toBe(200)
  expect((await read(a, '2026-03-08', '2026-03-16')).events).toEqual([])
  expect((await read(a, '2026-04-04', '2026-04-05')).events).toMatchObject([
    { slot: '2026-03-08T09:00', firstDay: '2026-04-04' },
  ])
  const split = {
    type: 'split',
    id,
    slot: '2026-03-15T09:00',
    event: {
      ...series,
      span: {
        kind: 'timed',
        start: '2026-03-22T09:00',
        end: '2026-03-22T10:00',
        zone: 'America/Chicago',
      },
      repeat: { frequency: 'weekly', step: 2, until: null },
    },
  } satisfies EventCommand
  expect((await write(a, split, 1)).status).toBe(409)
  expect((await write(a, { ...split, slot: '2026-03-22T09:00' }, 1)).status).toBe(200)
  expect((await read(a, '2026-03-22', '2026-04-12')).events.map((o) => o.firstDay)).toEqual([
    '2026-03-22',
    '2026-04-04',
    '2026-04-05',
  ])
})
it('reads the same task identities through month, week and agenda ranges and follows task writes', async ({
  onTestFinished,
}) => {
  const { client, db } = await setup(onTestFinished)
  const a = await client('Alex'),
    b = await client('Sam')
  const definition: TaskDraft = {
    title: 'Bins',
    notes: '',
    assigneeId: null,
    category: '',
    priority: 'normal',
    dueDate: '2026-03-02',
    recurrence: 'weekly',
    step: 1,
    untilDate: null,
  }
  const { id } = taskSaved.parse(await (await task(a, { type: 'create', task: definition })).json())
  const row = {
    taskId: id,
    slot: '2026-03-09',
    date: '2026-03-09',
    title: 'Bins',
    completed: false,
  }
  for (const [from, to] of [
    ['2026-03-01', '2026-04-01'],
    ['2026-03-09', '2026-03-16'],
    ['2026-03-09', '2026-03-10'],
  ]) {
    expect((await read(b, from, to)).tasks.filter((t) => t.date === row.date)).toEqual([row])
  }
  expect(
    (
      await task(
        a,
        { type: 'occurrence', id, slot: row.slot, change: { action: 'complete', version: 0 } },
        1,
      )
    ).status,
  ).toBe(200)
  expect((await read(b, '2026-03-09', '2026-03-10')).tasks).toEqual([{ ...row, completed: true }])
  await task(
    a,
    {
      type: 'occurrence',
      id,
      slot: '2026-03-16',
      change: { action: 'move', version: 0, date: '2026-03-18' },
    },
    1,
  )
  await task(
    a,
    { type: 'occurrence', id, slot: '2026-03-23', change: { action: 'skip', version: 0 } },
    1,
  )
  expect((await read(b, '2026-03-16', '2026-03-24')).tasks.map((t) => t.date)).toEqual([
    '2026-03-18',
  ])
  expect(
    (
      await task(
        a,
        { type: 'split', id, slot: '2026-03-30', task: { ...definition, dueDate: '2026-03-31' } },
        1,
      )
    ).status,
  ).toBe(200)
  expect((await read(b, '2026-03-30', '2026-04-02')).tasks.map((t) => t.date)).toEqual([
    '2026-03-31',
  ])
  expect((await db.prepare('SELECT count(*) AS n FROM calendar_events').first())?.n).toBe(0)
})
it('upgrades a Tasks database without modifying existing definitions', async ({
  onTestFinished,
}) => {
  const runtime = worker()
  onTestFinished(() => runtime.dispose())
  const db = await runtime.getD1Database('DB')
  const offset = migrations.findIndex((sql) => sql.startsWith('CREATE TABLE calendar_events ('))
  expect(offset).toBeGreaterThan(0)
  for (const sql of migrations.slice(0, offset)) await db.prepare(sql).run()
  await db.prepare("INSERT INTO households(id,name) VALUES('home','Test')").run()
  await db
    .prepare(
      "INSERT INTO tasks(household_id,id,title,notes,category,priority) VALUES('home','test','Plants','','','normal')",
    )
    .run()
  const before = await db.prepare('SELECT * FROM tasks').first()
  for (const sql of migrations.slice(offset)) await db.prepare(sql).run()
  expect(await db.prepare('SELECT * FROM tasks').first()).toEqual(before)
  expect((await db.prepare('SELECT count(*) AS n FROM calendar_events').first())?.n).toBe(0)
})

it('projects absolute timed events in the configured household zone without shifting date-only events', async ({
  onTestFinished,
}) => {
  const { client, db } = await setup(onTestFinished)
  const a = await client('Alex')
  const allDay = {
    ...draft,
    title: 'Date only',
    span: { kind: 'allDay' as const, start: '2026-03-08', end: '2026-03-09' },
  }
  const timed = {
    ...draft,
    title: 'Late call',
    span: {
      kind: 'timed' as const,
      start: '2026-03-08T23:15',
      end: '2026-03-08T23:45',
      zone: 'America/Chicago',
    },
  }
  expect((await write(a, { type: 'create', event: allDay })).status).toBe(201)
  expect((await write(a, { type: 'create', event: timed })).status).toBe(201)
  expect((await read(a, '2026-03-08', '2026-03-09')).events.map((o) => o.title)).toEqual([
    'Date only',
    'Late call',
  ])
  await db.prepare("UPDATE households SET time_zone='Asia/Tokyo' WHERE id='home'").run()
  const tokyo = await read(a, '2026-03-08', '2026-03-10')
  expect(tokyo.zone).toBe('Asia/Tokyo')
  expect(tokyo.events.map((o) => [o.title, o.firstDay])).toEqual([
    ['Date only', '2026-03-08'],
    ['Late call', '2026-03-09'],
  ])
  expect(tokyo.events[1]?.span).toMatchObject({
    zone: 'America/Chicago',
    startUtc: '2026-03-09T04:15:00.000Z',
  })
})
