import { createItem, type ItemInput } from '../../contracts/groceries'
import { Problem, missing, type RequestContext } from '../http'

export const availableGroceryList =
  'SELECT id FROM grocery_lists WHERE household_id=? AND id=? AND archived_at IS NULL'

export async function groceryDestinations(c: RequestContext) {
  const rows = await c.env.DB.prepare(
    'SELECT id,name FROM grocery_lists WHERE household_id=? AND archived_at IS NULL ORDER BY name,id',
  )
    .bind(c.var.actor.household)
    .all()
  return c.json({ lists: rows.results })
}

export function recipeItems(
  db: D1Database,
  household: string,
  listId: string,
  lines: ItemInput[],
  attempt: string,
  now: string,
) {
  const rows = lines.map((line) => {
    const result = createItem.safeParse(line)
    if (!result.success)
      throw new Problem(
        422,
        'invalid_input',
        'A selected ingredient is too long for the grocery list. Shorten its quantity or note, or deselect it.',
      )
    return { ...result.data, id: crypto.randomUUID() }
  })
  const admitted = 'EXISTS(SELECT 1 FROM recipe_operations WHERE attempt=?)'
  return [
    db
      .prepare(
        `INSERT INTO grocery_items(household_id,id,list_id,created_at,updated_at,name,quantity,unit,category,notes)
 SELECT ?,json_extract(value,'$.id'),?,?,?,json_extract(value,'$.name'),json_extract(value,'$.quantity'),
 json_extract(value,'$.unit'),json_extract(value,'$.category'),json_extract(value,'$.notes')
 FROM json_each(?) WHERE ${admitted}`,
      )
      .bind(household, listId, now, now, JSON.stringify(rows), attempt),
    db
      .prepare(
        `UPDATE grocery_lists SET version=version+1,updated_at=? WHERE household_id=? AND id=? AND ${admitted}`,
      )
      .bind(now, household, listId, attempt),
  ]
}

export async function requireGroceryList(db: D1Database, household: string, listId: string) {
  if (!(await db.prepare(availableGroceryList).bind(household, listId).first())) return missing()
}
