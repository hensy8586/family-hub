import { recipeCommand } from '../../contracts/recipes'
import { ingredientAmount } from '../../domain/recipe-content'
import { availableGroceryList, recipeItems, requireGroceryList } from '../groceries/recipe-items'
import { adult, digest, missing, Problem, readJson, signedOut, type RequestContext } from '../http'
import { activeSession } from '../session'
import { recipeColumns, decodeRecipe } from './read'

const admitted = 'EXISTS(SELECT 1 FROM recipe_operations WHERE attempt=?)'
const stale = () =>
  new Problem(
    412,
    'stale_version',
    'This recipe changed. Refresh and review before saving or transferring.',
  )
function revision(value: string | undefined) {
  const match = /^"([1-9]\d*)"$/.exec(value ?? '')
  if (!match || !Number.isSafeInteger(Number(match[1])))
    throw new Problem(428, 'precondition', 'Refresh before editing or transferring.')
  return Number(match[1])
}

export async function writeRecipe(c: RequestContext) {
  const actor = c.var.actor
  adult(actor)
  const parsed = recipeCommand.safeParse(await readJson(c, 1024 * 1024))
  if (!parsed.success)
    throw new Problem(
      422,
      'invalid_input',
      'Check the recipe fields, ingredient amounts and file format.',
    )
  const command = parsed.data
  const existing = 'id' in command
  const creates =
    command.type === 'create' || command.type === 'import' || command.type === 'duplicate'
  const version = existing ? revision(c.req.header('If-Match')) : 0
  const key = c.req.header('Idempotency-Key')
  if (!key || !/^[a-zA-Z0-9_-]{16,100}$/.test(key))
    throw new Problem(422, 'invalid_input', 'Missing or invalid request key.')
  const db = c.env.DB
  const h = actor.household
  const fingerprint = await digest(JSON.stringify([version, command]))
  const attempt = crypto.randomUUID()
  const lookup = db
    .prepare(
      `SELECT result_id AS id,item_count AS count,fingerprint,expires_at<=unixepoch() AS expired
 FROM recipe_operations WHERE household_id=? AND principal=? AND request_key=?
 AND EXISTS(SELECT 1 ${activeSession} AND s.id=?)`,
    )
    .bind(h, actor.member, key, actor.id)
  type Receipt = { id: string; count: number; fingerprint: string; expired: number }
  function reply(result: Receipt, replayed: boolean) {
    if (result.fingerprint !== fingerprint || result.expired)
      throw new Problem(409, 'key_reused', 'Review the recipe before trying again.')
    return c.json(
      { id: result.id, count: result.count, replayed },
      creates && !replayed ? 201 : 200,
    )
  }
  const previous = await lookup.first<Receipt>()
  if (previous) return reply(previous, true)

  try {
    const id = creates ? crypto.randomUUID() : command.id
    const guards = [
      `EXISTS(SELECT 1 ${activeSession} AND s.id=? AND s.household_id=? AND s.member_id=? AND s.kind='adult')`,
    ]
    const bindings: (string | number)[] = [actor.id, h, actor.member]
    const now = new Date().toISOString()
    const writes: D1PreparedStatement[] = []
    let count = 0
    const before = existing
      ? await db
          .prepare(
            `SELECT ${recipeColumns} FROM recipes WHERE household_id=? AND id=? AND archived_at IS NULL`,
          )
          .bind(h, command.id)
          .first()
      : null
    const recipe = before ? decodeRecipe(before) : null
    if (existing) {
      if (!recipe) return missing()
      if (recipe.version !== version) throw stale()
      guards.push(
        'EXISTS(SELECT 1 FROM recipes WHERE household_id=? AND id=? AND version=? AND archived_at IS NULL)',
      )
      bindings.push(h, command.id, version)
    }

    if (command.type === 'create' || command.type === 'duplicate' || command.type === 'import') {
      let body
      if (command.type === 'create') body = command.recipe
      else if (command.type === 'import') body = command.document.recipe
      else {
        if (!recipe) return missing()
        const title = recipe.recipe.title
        body = { ...recipe.recipe, title: title.length <= 153 ? title + ' (copy)' : title }
      }
      writes.push(
        db
          .prepare(
            `INSERT INTO recipes(household_id,id,payload,updated_at)
 SELECT ?,?,?,? WHERE ${admitted}`,
          )
          .bind(h, id, JSON.stringify(body), now, attempt),
      )
    } else if (command.type === 'edit' || command.type === 'favorite') {
      if (!recipe) return missing()
      const body =
        command.type === 'edit' ? command.recipe : { ...recipe.recipe, favorite: command.favorite }
      writes.push(
        db
          .prepare(
            `UPDATE recipes SET payload=?,updated_at=?,version=version+1
 WHERE household_id=? AND id=? AND ${admitted}`,
          )
          .bind(JSON.stringify(body), now, h, id, attempt),
      )
    } else if (command.type === 'archive') {
      writes.push(
        db
          .prepare(
            `UPDATE recipes SET archived_at=?,updated_at=?,version=version+1
 WHERE household_id=? AND id=? AND ${admitted}`,
          )
          .bind(now, now, h, id, attempt),
      )
    } else {
      if (!recipe) return missing()
      const { listId, servings } = command
      const ids = new Set(command.ingredients)
      const selected = recipe.recipe.ingredients.filter((row) => ids.has(row.id))
      if (selected.length !== ids.size)
        throw new Problem(422, 'invalid_input', 'Select ingredients from this recipe.')
      await requireGroceryList(db, h, listId)
      guards.push(`EXISTS(${availableGroceryList})`)
      bindings.push(h, listId)
      writes.push(
        ...recipeItems(
          db,
          h,
          listId,
          selected.map((row) => ({
            listId,
            name: row.name,
            quantity: ingredientAmount(row, recipe.recipe.servings, servings),
            unit: row.unit,
            category: '',
            notes: (row.optional ? 'Optional' + (row.notes ? ' · ' : '') : '') + row.notes,
          })),
          attempt,
          now,
        ),
      )
      count = selected.length
    }
    const results = await db.batch<Receipt>([
      db
        .prepare(
          `INSERT INTO recipe_operations(household_id,principal,request_key,fingerprint,attempt,result_id,item_count,expires_at)
 SELECT ?,?,?,?,?,?,?,unixepoch()+86400 WHERE ${guards.join(' AND ')}
 ON CONFLICT(household_id,principal,request_key) DO NOTHING`,
        )
        .bind(h, actor.member, key, fingerprint, attempt, id, count, ...bindings),
      ...writes,
      lookup,
    ])
    const result = results[results.length - 1]?.results[0]
    if (result) return reply(result, !results[0]?.meta.changes)
    if (!(await db.prepare(`SELECT 1 ${activeSession} AND s.id=?`).bind(actor.id).first()))
      return signedOut()
    if (command.type === 'transfer') await requireGroceryList(db, h, command.listId)
    throw stale()
  } catch (error) {
    if (error instanceof Problem && [404, 409, 412].includes(error.status)) {
      const saved = await lookup.first<Receipt>()
      if (saved) return reply(saved, true)
    }
    throw error
  }
}
