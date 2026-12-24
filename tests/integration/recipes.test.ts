import { expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { migrations, setup, worker } from '../worker'
import {
  portableRecipe,
  recipeBook,
  recipeSaved,
  type RecipeCommand,
  type RecipeDraft,
} from '../../src/contracts/recipes'
import { eggs, pancakes } from '../recipe-fixtures'

type Client = Awaited<ReturnType<Awaited<ReturnType<typeof setup>>['client']>>
const write = (p: Client, body: RecipeCommand, version?: number, key?: string) =>
  p.request('recipes/changes', 'POST', body, version, key)
const read = async (p: Client) =>
  recipeBook.parse(await (await p.request('recipes')).json()).recipes
async function create(p: Client, recipe: RecipeDraft) {
  const response = await write(p, { type: 'create', recipe })
  expect(response.status).toBe(201)
  return recipeSaved.parse(await response.json()).id
}

it('guards recipe CRUD and detects simultaneous edits across authorized sessions', async ({
  onTestFinished,
}) => {
  const { client, mf, origin } = await setup(onTestFinished)
  const a = await client('Alex'),
    b = await client('Sam'),
    wall = await client('Kitchen', 'home', true),
    other = await client('Other', 'away')
  expect((await mf.dispatchFetch(origin + '/api/recipes')).status).toBe(401)
  const id = await create(a, eggs)
  expect((await read(b))[0]?.recipe).toEqual(eggs)
  expect((await read(wall))[0]?.recipe).toEqual(eggs)
  expect(await read(other)).toEqual([])
  expect((await write(other, { type: 'archive', id }, 1)).status).toBe(404)
  expect((await other.request('recipes/' + id + '/export/json')).status).toBe(404)
  expect((await write(wall, { type: 'favorite', id, favorite: false }, 1)).status).toBe(403)
  expect((await wall.request('recipes/' + id + '/export/json')).status).toBe(403)
  const responses = await Promise.all([
    write(a, { type: 'edit', id, recipe: { ...eggs, title: '番茄炒蛋 · New title' } }, 1),
    write(b, { type: 'favorite', id, favorite: false }, 1),
  ])
  expect(responses.map((response) => response.status).sort()).toEqual([200, 412])
  const current = (await read(b))[0]!
  const copy = recipeSaved.parse(
    await (await write(b, { type: 'duplicate', id }, current.version)).json(),
  )
  expect(copy.id).not.toBe(id)
  expect((await read(a)).find((r) => r.id === copy.id)?.recipe.title).toMatch(/\(copy\)$/)
  expect((await write(a, { type: 'archive', id }, current.version)).status).toBe(200)
  expect((await read(b)).map((r) => r.id)).toEqual([copy.id])
})

it('round-trips multilingual JSON and rejects malformed or unsupported imports', async ({
  onTestFinished,
}) => {
  const { client } = await setup(onTestFinished)
  const a = await client('Alex'),
    other = await client('Other', 'away')
  const id = await create(a, eggs)
  const exported = await a.request('recipes/' + id + '/export/json')
  expect(exported.headers.get('content-disposition')).toContain('attachment')
  expect(exported.headers.get('cache-control')).toBe('private, no-store')
  const document = portableRecipe.parse(await exported.json())
  expect(document.recipe).toEqual(eggs)
  const key = randomUUID()
  const imported = await write(other, { type: 'import', document }, undefined, key)
  expect(imported.status).toBe(201)
  const copy = recipeSaved.parse(await imported.json())
  expect(copy.id).not.toBe(id)
  expect((await write(other, { type: 'import', document }, undefined, key)).status).toBe(200)
  expect((await read(other)).map((r) => r.recipe)).toEqual([eggs])
  expect(await (await other.request('recipes/' + copy.id + '/export/json')).json()).toEqual(
    document,
  )
  const markdown = await (await other.request('recipes/' + copy.id + '/export/markdown')).text()
  expect(markdown).toContain('番茄炒蛋')
  expect(markdown).toContain('葱花可以省略')
  for (const bad of [
    { type: 'import', document: { ...document, format: 'unknown' } },
    {
      type: 'import',
      document: {
        ...document,
        recipe: { ...eggs, ingredients: [{ ...eggs.ingredients[0], quantity: '1/0' }] },
      },
    },
    {
      type: 'import',
      document: { ...document, recipe: { ...eggs, steps: [eggs.steps[0], eggs.steps[0]] } },
    },
    { type: 'import', document: { ...document, recipe: { ...eggs, photos: [{}] } } },
  ])
    expect((await other.request('recipes/changes', 'POST', bad)).status).toBe(422)
  expect(await read(other)).toHaveLength(1)
})

it('appends exactly one independent grocery snapshot under concurrent retries', async ({
  onTestFinished,
}) => {
  const { client } = await setup(onTestFinished)
  const a = await client('Alex'),
    b = await client('Sam'),
    other = await client('Other', 'away')
  const id = await create(a, eggs)
  const listId = await b.create('lists', { name: 'Saturday market' })
  const foreign = await other.create('lists', { name: 'Away' })
  const ingredients = eggs.ingredients.map((row) => row.id)
  const transfer = {
    type: 'transfer',
    id,
    listId,
    servings: 6,
    ingredients,
  } satisfies RecipeCommand
  expect((await write(a, { ...transfer, listId: foreign }, 1)).status).toBe(404)
  expect((await write(a, { ...transfer, ingredients: [randomUUID()] }, 1)).status).toBe(422)
  const key = randomUUID()
  const [one, two] = await Promise.all([write(a, transfer, 1, key), write(a, transfer, 1, key)])
  expect(one.status).toBe(200)
  expect(two.status).toBe(200)
  const results = await Promise.all([one.json(), two.json()])
  expect(results.map((raw) => recipeSaved.parse(raw).replayed).sort()).toEqual([false, true])
  expect((await write(a, { ...transfer, servings: 5 }, 1, key)).status).toBe(409)
  const board = await b.board()
  expect(board.lists[0]?.version).toBe(2)
  expect(board.items).toHaveLength(6)
  const quantity = (name: string) => board.items.find((row) => row.name === name)?.quantity
  expect([
    quantity('鸡蛋'),
    quantity('生抽'),
    quantity('水'),
    quantity('Garlic'),
    quantity('葱花'),
  ]).toEqual(['3', '2¼', '½', '3–4½', '适量'])
  expect(board.items.find((row) => row.name === '葱花')).toMatchObject({
    notes: 'Optional · 撒在上面',
    unit: '',
  })
  expect((await write(a, { type: 'edit', id, recipe: pancakes }, 1)).status).toBe(200)
  expect((await write(a, transfer, 1)).status).toBe(412)
  expect((await write(a, transfer, 1, key)).status).toBe(200)
  expect((await b.board()).items).toEqual(board.items)
})

it('preserves existing groceries on upgrade and rolls back a failed transfer', async ({
  onTestFinished,
}) => {
  const runtime = worker()
  onTestFinished(() => runtime.dispose())
  const upgrade = await runtime.getD1Database('DB')
  const offset = migrations.findIndex((sql) => sql.startsWith('CREATE TABLE recipes ('))
  expect(offset).toBeGreaterThan(0)
  for (const sql of migrations.slice(0, offset)) await upgrade.prepare(sql).run()
  await upgrade.prepare("INSERT INTO households(id,name) VALUES('home','Test')").run()
  await upgrade
    .prepare(
      "INSERT INTO grocery_lists(household_id,id,name,created_at,updated_at) VALUES('home','test','Pantry','t','t')",
    )
    .run()
  const before = await upgrade.prepare('SELECT * FROM grocery_lists').first()
  for (const sql of migrations.slice(offset)) await upgrade.prepare(sql).run()
  expect(await upgrade.prepare('SELECT * FROM grocery_lists').first()).toEqual(before)
  const { client, db } = await setup(onTestFinished)
  const a = await client('Alex')
  const id = await create(a, pancakes)
  const listId = await a.create('lists', { name: 'Shop' })
  await db
    .prepare(
      "CREATE TRIGGER fail_salt BEFORE INSERT ON grocery_items WHEN NEW.name='Salt' BEGIN SELECT RAISE(ABORT,'fixture failure'); END",
    )
    .run()
  const command = {
    type: 'transfer',
    id,
    listId,
    ingredients: pancakes.ingredients.map((row) => row.id),
    servings: 6,
  } satisfies RecipeCommand
  const key = randomUUID()
  expect((await write(a, command, 1, key)).status).toBe(503)
  const board = await a.board()
  expect(board.lists[0]?.version).toBe(1)
  expect(board.items).toEqual([])
  await db.prepare('DROP TRIGGER fail_salt').run()
  expect((await write(a, command, 1, key)).status).toBe(200)
  expect((await a.board()).items).toHaveLength(3)
})
