import type { Context } from 'hono'
import type { Session } from '../contracts/session'

export type Actor = Session & { household: string; member: string }
export type AppEnv = { Bindings: Env; Variables: { actor: Actor } }
export type RequestContext = Context<AppEnv>
export class Problem extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 412 | 413 | 415 | 422 | 428,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}
export function denied(): never {
  throw new Problem(403, 'forbidden', 'Action not permitted.')
}
export function signedOut(): never {
  throw new Problem(401, 'signed_out', 'Sign in to continue.')
}
export function missing(): never {
  throw new Problem(404, 'not_found', 'Record not found.')
}
export function adult(actor: Actor) {
  if (actor.kind !== 'adult') denied()
}

export async function readJson(c: RequestContext, limit = 16 * 1024): Promise<unknown> {
  if (c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
    throw new Problem(415, 'json_required', 'Send JSON.')
  const reader = c.req.raw.body?.getReader()
  let text = ''
  if (reader) {
    const decoder = new TextDecoder()
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw new Problem(413, 'too_large', 'Request too large.')
      }
      text += decoder.decode(value, { stream: true })
    }
    text += decoder.decode()
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new Problem(400, 'invalid_json', 'Invalid JSON.')
  }
}

export async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, '0')).join('')
}
