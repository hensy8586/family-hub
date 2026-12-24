// Imported only by the Vite development server. Never accept real identities here.
import { setCookie } from 'hono/cookie'
import { localIdentity } from '../contracts/session'
import { denied, digest, readJson, type RequestContext } from './http'
import { cookieName } from './session'

export async function localSession(c: RequestContext) {
  const origin = new URL(c.req.url)
  if (origin.hostname !== '127.0.0.1' || c.req.header('Origin') !== origin.origin) return denied()
  const input = localIdentity.safeParse(await readJson(c))
  if (!input.success) return denied()
  const display = input.data === 'Kitchen'
  const member = display ? 'Alex' : input.data
  const db = c.env.DB
  const secret = crypto.randomUUID() + crypto.randomUUID()
  await db
    .batch([
      db.prepare(
        "INSERT OR IGNORE INTO households(id,name) VALUES('local-demo','Practice household')",
      ),
      db
        .prepare(
          "INSERT OR IGNORE INTO memberships(household_id,id,display_name) VALUES('local-demo',?,?)",
        )
        .bind(member, member),
      db
        .prepare(
          `INSERT INTO sessions(digest,id,household_id,member_id,kind,issued_at,expires_at,idle_until)
 SELECT ?,?,'local-demo',id,?,unixepoch(),unixepoch()+86400,unixepoch()+86400
 FROM memberships WHERE household_id='local-demo' AND id=? AND active=1`,
        )
        .bind(await digest(secret), crypto.randomUUID(), display ? 'display' : 'adult', member),
    ])
    .then((results) => {
      if (!results[2]?.meta.changes) denied()
    })
  setCookie(c, cookieName, secret, { httpOnly: true, sameSite: 'Strict', path: '/', maxAge: 86400 })
  return c.body(null, 204)
}
