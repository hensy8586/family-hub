import { z } from 'zod'
const id = z.uuid()
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !s.includes('\0'))
export const listInput = z.strictObject({ name: text(80).refine(Boolean) })
export const itemFields = z.strictObject({
  name: text(160).refine(Boolean),
  quantity: text(40),
  unit: text(30),
  category: text(60),
  notes: text(600),
})
export const itemInput = itemFields.extend({ listId: id })
export const createItem = itemInput.extend({
  quantity: itemFields.shape.quantity.default(''),
  unit: itemFields.shape.unit.default(''),
  category: itemFields.shape.category.default(''),
  notes: itemFields.shape.notes.default(''),
})
export const itemPatch = itemInput
  .extend({ checked: z.boolean() })
  .partial()
  .refine((p) => Object.keys(p).length > 0)
const version = z.number().int().positive()
const record = {
  id,
  version,
  createdAt: z.string(),
  updatedAt: z.string(),
  archivedAt: z.string().nullable(),
  archivedBy: z.string().nullable(),
}
export const groceryList = listInput.extend(record)
export const groceryItem = itemInput.extend({
  ...record,
  checkedAt: z.string().nullable(),
  checkedBy: z.string().nullable(),
})
export const groceries = z.strictObject({
  lists: z.array(groceryList),
  items: z.array(groceryItem),
})
export const groceryExport = groceries.extend({
  format: z.literal('family-hub/groceries/v1'),
  exportedAt: z.string(),
})
export const saved = z.strictObject({ id, version, replayed: z.boolean() })
export const summary = z.strictObject({
  lists: z.array(
    z.strictObject({ id, name: z.string(), remaining: z.number().int().nonnegative() }),
  ),
})
export type Groceries = z.infer<typeof groceries>
export type Item = z.infer<typeof groceryItem>
export type List = z.infer<typeof groceryList>
export type ItemInput = z.infer<typeof itemInput>
export type Patch = z.infer<typeof itemPatch>
