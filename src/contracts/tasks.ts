import { z } from 'zod'

export const dateOnly = z.string().refine((value) => {
  if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00Z')
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value
}, 'Enter a valid date.')
export const slotSchema = z.union([z.literal('once'), dateOnly])
export const frequency = z.enum(['daily', 'weekly', 'monthly', 'yearly'])
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => !value.includes('\0'))
const taskFields = z.strictObject({
  title: text(160).refine(Boolean),
  notes: text(1500),
  assigneeId: text(128).nullable(),
  category: text(60),
  priority: z.enum(['low', 'normal', 'high']),
  dueDate: dateOnly.nullable(),
  recurrence: frequency.nullable(),
  step: z.number().int().min(1).max(99),
  untilDate: dateOnly.nullable(),
})
export const validSchedule = (value: z.infer<typeof taskFields>) =>
  value.recurrence
    ? value.dueDate !== null && (!value.untilDate || value.untilDate >= value.dueDate)
    : value.untilDate === null && value.step === 1
export const taskInput = taskFields.refine(validSchedule)
export const taskSchema = taskFields.extend({
  id: z.uuid(),
  version: z.number().int().positive(),
  stopBefore: dateOnly.nullable(),
  archivedAt: z.string().nullable(),
})
export const occurrenceSchema = z.strictObject({
  task: taskSchema,
  slot: slotSchema,
  date: dateOnly.nullable(),
  version: z.number().int().nonnegative(),
  state: z.enum(['open', 'completed', 'skipped']),
})
export const taskPage = z.strictObject({
  today: dateOnly,
  from: dateOnly,
  to: dateOnly,
  members: z.array(z.strictObject({ id: z.string(), name: z.string(), active: z.number() })),
  occurrences: z.array(occurrenceSchema),
  moreBefore: z.boolean(),
  moreAfter: z.boolean(),
})
const actionSchema = z.enum(['complete', 'reopen', 'move', 'skip', 'restore'])
export const occurrenceChange = z
  .strictObject({
    action: actionSchema,
    version: z.number().int().nonnegative(),
    date: dateOnly.optional(),
  })
  .refine((value) => (value.action === 'move') === (value.date !== undefined))
export const splitInput = z.strictObject({ slot: dateOnly, task: taskInput })
export const taskSaved = z.strictObject({ id: z.uuid(), replayed: z.boolean() })
export const taskHistory = z.strictObject({
  events: z.array(
    z.strictObject({
      sequence: z.number(),
      taskId: z.uuid(),
      slot: slotSchema,
      action: actionSchema,
      actor: z.string(),
      title: z.string(),
      date: dateOnly.nullable(),
      at: z.string(),
    }),
  ),
  next: z.number().nullable(),
})
export type TaskDraft = z.infer<typeof taskFields>
export type Task = z.infer<typeof taskSchema>
export type Occurrence = z.infer<typeof occurrenceSchema>
export type TaskPage = z.infer<typeof taskPage>

export const taskCommand = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create'), task: taskInput }),
  z.strictObject({ type: z.literal('edit'), id: z.uuid(), task: taskInput }),
  z.strictObject({ type: z.literal('archive'), id: z.uuid() }),
  z.strictObject({ type: z.literal('split'), id: z.uuid(), slot: dateOnly, task: taskInput }),
  z.strictObject({
    type: z.literal('occurrence'),
    id: z.uuid(),
    slot: slotSchema,
    change: occurrenceChange,
  }),
])
export type TaskCommand = z.infer<typeof taskCommand>

export const taskSummarySchema = z.strictObject({
  dueToday: z.number().int().nonnegative(),
  undated: z.number().int().nonnegative(),
})
