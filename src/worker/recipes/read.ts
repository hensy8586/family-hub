import { z } from 'zod'
import { portableRecipe, recipeBook, recipeRecord } from '../../contracts/recipes'
import { markdownRecipe } from '../../domain/recipe-content'
import { adult, missing, type RequestContext } from '../http'

export const recipeColumns = 'id,version,updated_at AS updatedAt,payload'
const record = z.object({
  id: z.string(),
  version: z.number(),
  updatedAt: z.string(),
  payload: z.string(),
})
export function decodeRecipe(raw: unknown) {
  const { payload, ...fields } = record.parse(raw)
  return recipeRecord.parse({ ...fields, recipe: JSON.parse(payload) })
}

export async function readCookbook(c: RequestContext) {
  const rows = await c.env.DB.prepare(
    `SELECT ${recipeColumns} FROM recipes WHERE household_id=? AND archived_at IS NULL ORDER BY updated_at DESC,id`,
  )
    .bind(c.var.actor.household)
    .all()
  return c.json(recipeBook.parse({ recipes: rows.results.map(decodeRecipe) }))
}
export async function exportRecipe(c: RequestContext) {
  adult(c.var.actor)
  const row = await c.env.DB.prepare(
    `SELECT ${recipeColumns} FROM recipes WHERE household_id=? AND id=? AND archived_at IS NULL`,
  )
    .bind(c.var.actor.household, c.req.param('id'))
    .first()
  if (!row) return missing()
  const { recipe } = decodeRecipe(row)
  const format = c.req.param('format')
  if (format === 'json') {
    c.header('Content-Disposition', 'attachment; filename="family-hub-recipe.json"')
    return c.json(portableRecipe.parse({ format: 'family-hub/recipe-v1', recipe }))
  }
  if (format === 'markdown') {
    c.header('Content-Disposition', 'attachment; filename="family-hub-recipe.md"')
    return c.body(markdownRecipe(recipe), 200, { 'Content-Type': 'text/markdown; charset=utf-8' })
  }
  return missing()
}
