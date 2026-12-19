import { readFileSync } from 'node:fs'
import { Miniflare } from 'miniflare'
import { expect, it } from 'vitest'
import { apiError } from '../../src/contracts/health'

const migrations = ['0001_households.sql', '0002_household_time_zone.sql'].map((file) =>
  readFileSync('migrations/' + file, 'utf8').trim(),
)
function worker() {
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
it('boots from empty D1 and rejects invalid versions', async ({ onTestFinished }) => {
  const mf = worker()
  onTestFinished(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  for (const sql of migrations) await db.prepare(sql).run()
  await expect(
    db.prepare("INSERT INTO households(id,name,version) VALUES('x','test',0)").run(),
  ).rejects.toThrow(/CHECK/)
  const response = await mf.dispatchFetch('http://localhost/api/health')
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toEqual({ status: 'ready' })
})
it('fails safely until upgraded and preserves existing households', async ({ onTestFinished }) => {
  const mf = worker()
  onTestFinished(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  await db.prepare(migrations[0]!).run()
  await db
    .prepare('INSERT INTO households(id,name,version) VALUES(?,?,?)')
    .bind('one', 'Test 家', 3)
    .run()
  const before = await mf.dispatchFetch('http://localhost/api/health')
  expect(before.status).toBe(503)
  expect(apiError.parse(await before.json()).error).toEqual({
    code: 'unavailable',
    message: 'Service unavailable.',
    requestId: expect.any(String),
  })
  await db.prepare(migrations[1]!).run()
  expect(await db.prepare('SELECT id,name,version,time_zone FROM households').first()).toEqual({
    id: 'one',
    name: 'Test 家',
    version: 3,
    time_zone: 'America/Chicago',
  })
  const after = await mf.dispatchFetch('http://localhost/api/health')
  expect(await after.json()).toEqual({ status: 'ready' })
})
