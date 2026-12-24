import { getCookie, deleteCookie } from 'hono/cookie'
import type { MiddlewareHandler } from 'hono'
import {
  adult,
  denied,
  digest,
  signedOut,
  type Actor,
  type AppEnv,
  type RequestContext,
} from './http'
import { sessionSchema } from '../contracts/session'

declare const __LOCAL_DEMO__: boolean
export const cookieName = __LOCAL_DEMO__ ? 'fh-local' : '__Host-fh'

export const activeSession = `FROM sessions s JOIN memberships m ON m.household_id=s.household_id AND m.id=s.member_id
 WHERE m.active=1 AND s.revoked_at IS NULL AND s.expires_at>unixepoch() AND s.idle_until>unixepoch()`

export const authorize: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, cookieName)
  if (!token || token.length > 128) return signedOut()
  const actor = await c.env.DB.prepare(
    `SELECT s.id, s.kind, s.household_id AS household, s.member_id AS member,
 CASE s.kind WHEN 'display' THEN 'Kitchen' ELSE m.display_name END AS name
 ${activeSession} AND s.digest=?`,
  )
    .bind(await digest(token))
    .first<Omit<Actor, 'csrf'>>()
  if (!actor || (c.req.header('X-Session') && c.req.header('X-Session') !== actor.id))
    return signedOut()
  const csrf = await digest('csrf:' + token)
  if (!['GET', 'HEAD'].includes(c.req.method)) {
    const provided = new TextEncoder().encode(c.req.header('X-CSRF-Token') ?? '')
    if (
      c.req.header('Origin') !== new URL(c.req.url).origin ||
      provided.length !== 64 ||
      !crypto.subtle.timingSafeEqual(provided, new TextEncoder().encode(csrf))
    )
      return denied()
  }
  c.set('actor', { ...actor, csrf })
  await next()
}
export function sessionInfo(c: RequestContext) {
  const { id, kind, name, csrf } = c.var.actor
  return c.json(sessionSchema.parse({ id, kind, name, csrf }))
}
export async function logout(c: RequestContext) {
  await c.env.DB.prepare('UPDATE sessions SET revoked_at=unixepoch() WHERE id=?')
    .bind(c.var.actor.id)
    .run()
  deleteCookie(c, cookieName, { path: '/', secure: !__LOCAL_DEMO__ })
  return c.body(null, 204)
}
export async function revokeDisplays(c: RequestContext) {
  adult(c.var.actor)
  await c.env.DB.prepare(
    "UPDATE sessions SET revoked_at=unixepoch() WHERE household_id=? AND kind='display' AND revoked_at IS NULL",
  )
    .bind(c.var.actor.household)
    .run()
  return c.body(null, 204)
}
