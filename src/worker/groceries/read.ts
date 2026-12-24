import { groceries, groceryExport, summary } from '../../contracts/groceries'
import { adult, type RequestContext } from '../http'

const recordFields = `id, name, version, created_at AS createdAt, updated_at AS updatedAt,
 archived_at AS archivedAt, archived_by AS archivedBy`

// Both queries see the same database snapshot. Export includes hidden history.
export async function readGroceries(c: RequestContext, history = false) {
  const actor = c.var.actor
  if (history) adult(actor)
  const db = c.env.DB
  const showNotes = actor.kind === 'adult'
  const [lists, items] = await db.batch([
    db
      .prepare(
        `SELECT ${recordFields} FROM grocery_lists WHERE household_id=? ${history ? '' : 'AND archived_at IS NULL'} ORDER BY created_at,id`,
      )
      .bind(actor.household),
    db
      .prepare(
        `SELECT ${recordFields},list_id AS listId, quantity, unit, category, ${showNotes ? 'notes' : "'' AS notes"},
 checked_at AS checkedAt, checked_by AS checkedBy FROM grocery_items WHERE household_id=?
 ${history ? '' : 'AND archived_at IS NULL AND list_id IN (SELECT id FROM grocery_lists WHERE household_id=? AND archived_at IS NULL)'}
 ORDER BY created_at,id`,
      )
      .bind(...(history ? [actor.household] : [actor.household, actor.household])),
  ])
  const data = { lists: lists?.results, items: items?.results }
  if (!history) return c.json(groceries.parse(data))
  c.header('Content-Disposition', 'attachment; filename="family-hub-groceries.json"')
  return c.json(
    groceryExport.parse({
      ...data,
      format: 'family-hub/groceries/v1',
      exportedAt: new Date().toISOString(),
    }),
  )
}
export async function grocerySummary(c: RequestContext) {
  const result = await c.env.DB.prepare(
    `SELECT l.id,l.name,count(i.id) AS remaining FROM grocery_lists l
 LEFT JOIN grocery_items i ON i.household_id=l.household_id AND i.list_id=l.id AND i.archived_at IS NULL AND i.checked_at IS NULL
 WHERE l.household_id=? AND l.archived_at IS NULL GROUP BY l.id ORDER BY l.created_at,l.id`,
  )
    .bind(c.var.actor.household)
    .all()
  return c.json(summary.parse({ lists: result.results }))
}
