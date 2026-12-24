import { createHash, randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { Miniflare } from 'miniflare'
import { sessionSchema } from '../src/contracts/session'
import { groceries, saved } from '../src/contracts/groceries'
export const migrations = readdirSync('migrations')
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .flatMap((file) =>
    readFileSync('migrations/' + file, 'utf8')
      .trim()
      .split(/;\s*\n/),
  )
export function worker() {
  const contents = readFileSync('.cloudflare/output/v1/workers/default/bundle/index.js', 'utf8')
  return new Miniflare({
    cf: false,
    workers: [
      {
        config: {
          name: 'family-hub',
          compatibilityDate: '2026-12-16',
          manifest: { mainModule: 'index.js', modules: { 'index.js': { type: 'esm', contents } } },
          env: { DB: { type: 'd1', id: 'test-db' } },
        },
      },
    ],
  })
}

export async function setup(finish: (cb: () => Promise<void>) => void) {
  const mf = worker()
  finish(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  for (const sql of migrations) await db.prepare(sql).run()
  const origin = 'https://family.test'
  for (const h of ['home', 'away'])
    await db.prepare('INSERT INTO households(id,name) VALUES(?,?)').bind(h, h).run()
  async function client(name: string, h = 'home', display = false) {
    const key = randomUUID()
    const hash = createHash('sha256').update(key).digest('hex')
    await db
      .prepare('INSERT INTO memberships(household_id,id,display_name) VALUES(?,?,?)')
      .bind(h, name, name)
      .run()
    await db
      .prepare(
        'INSERT INTO sessions VALUES (?,?,?,?,?,unixepoch(),unixepoch()+600,unixepoch()+600,NULL)',
      )
      .bind(hash, randomUUID(), h, name, display ? 'display' : 'adult')
      .run()
    const cookie = '__Host-fh=' + key
    const session = await mf.dispatchFetch(origin + '/api/auth/session', { headers: { cookie } })
    const { csrf } = sessionSchema.parse(await session.json())
    function request(
      path = '',
      method = 'GET',
      data?: unknown,
      version?: number,
      operation: string = randomUUID(),
      extra: Record<string, string> = {},
    ) {
      return mf.dispatchFetch(origin + '/api/' + path, {
        method,
        headers: {
          cookie,
          origin,
          'content-type': 'application/json',
          'X-CSRF-Token': csrf,
          'Idempotency-Key': operation,
          ...(version ? { 'If-Match': '"' + version + '"' } : {}),
          ...extra,
        },
        body: JSON.stringify(data),
      })
    }
    const board = async () => groceries.parse(await (await request('groceries')).json())
    const create = async (resource: string, data: unknown) => {
      const response = await request('groceries/' + resource, 'POST', data)
      if (response.status !== 201)
        throw new Error('Test fixture creation failed ' + response.status)
      return saved.parse(await response.json()).id
    }
    return { request, create, board, cookie }
  }
  return { db, mf, origin, client }
}
