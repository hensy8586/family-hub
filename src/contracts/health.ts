import { z } from 'zod'

export const health = z.strictObject({ status: z.literal('ready') })
export const apiError = z.strictObject({
  error: z.strictObject({
    code: z.enum([
      'not_found',
      'unavailable',
      'signed_out',
      'forbidden',
      'too_large',
      'invalid_json',
      'invalid_input',
      'json_required',
      'stale_version',
      'split_conflict',
      'key_reused',
      'precondition',
      'limit',
    ]),
    message: z.string(),
    requestId: z.string(),
  }),
})
