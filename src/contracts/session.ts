import { z } from 'zod'
export const sessionSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['adult', 'display']),
  csrf: z.string(),
})
export type Session = z.infer<typeof sessionSchema>
export const localIdentity = z.enum(['Alex', 'Sam', 'Kitchen'])
