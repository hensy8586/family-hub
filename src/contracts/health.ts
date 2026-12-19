import { z } from 'zod'

export const health = z.strictObject({ status: z.literal('ready') })
export const apiError = z.strictObject({
  error: z.strictObject({
    code: z.enum(['not_found', 'unavailable']),
    message: z.string(),
    requestId: z.string(),
  }),
})
