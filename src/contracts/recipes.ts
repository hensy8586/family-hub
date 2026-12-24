import { z } from 'zod'
import { validAmount } from '../domain/recipe-amounts'
import { createItem } from './groceries'

const uuid = z.uuid()
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine((s) => !s.includes('\0'))
const required = (max: number) => text(max).refine((s) => s.trim().length > 0)
export const servingCount = z.number().int().min(1).max(999)
export const recipeIngredient = z.strictObject({
  id: uuid,
  name: required(160),
  quantity: text(40).refine(validAmount, 'Check the fraction or range.'),
  unit: text(30),
  notes: text(600),
  optional: z.boolean(),
})
export const recipeStep = z.strictObject({ id: uuid, text: required(3000) })
const uniqueIds = (rows: { id: string }[]) =>
  new Set(rows.map((row) => row.id)).size === rows.length
export const recipeDraft = z.strictObject({
  title: required(160),
  description: text(1500),
  category: text(60),
  tags: z.array(required(50)).max(16),
  favorite: z.boolean(),
  prepMinutes: z.number().int().min(0).max(9999),
  cookMinutes: z.number().int().min(0).max(9999),
  servings: servingCount,
  ingredients: z.array(recipeIngredient).min(1).max(80).refine(uniqueIds),
  steps: z.array(recipeStep).min(1).max(80).refine(uniqueIds),
  preparation: text(3000),
  variations: text(3000),
})
export const recipeRecord = z.strictObject({
  id: uuid,
  version: z.number().int().positive(),
  updatedAt: z.iso.datetime(),
  recipe: recipeDraft,
})
export const recipeBook = z.strictObject({ recipes: z.array(recipeRecord) })
export const portableRecipe = z.strictObject({
  format: z.literal('family-hub/recipe-v1'),
  recipe: recipeDraft,
})
export const recipeCommand = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create'), recipe: recipeDraft }),
  z.strictObject({ type: z.literal('edit'), id: uuid, recipe: recipeDraft }),
  z.strictObject({ type: z.literal('duplicate'), id: uuid }),
  z.strictObject({ type: z.literal('archive'), id: uuid }),
  z.strictObject({ type: z.literal('favorite'), id: uuid, favorite: z.boolean() }),
  z.strictObject({ type: z.literal('import'), document: portableRecipe }),
  z.strictObject({
    type: z.literal('transfer'),
    id: uuid,
    listId: uuid,
    servings: servingCount,
    ingredients: z
      .array(uuid)
      .min(1)
      .max(80)
      .refine((ids) => new Set(ids).size === ids.length),
  }),
])
export const recipeSaved = z.strictObject({
  id: uuid,
  replayed: z.boolean(),
  count: z.number().int().nonnegative(),
})
export const groceryDestinations = z.strictObject({
  lists: z.array(z.strictObject({ id: uuid, name: z.string() })),
})
export type RecipeDraft = z.infer<typeof recipeDraft>
export type Recipe = z.infer<typeof recipeRecord>
export type Ingredient = z.infer<typeof recipeIngredient>
export type Step = z.infer<typeof recipeStep>
export type RecipeCommand = z.infer<typeof recipeCommand>
export const transferLine = createItem
