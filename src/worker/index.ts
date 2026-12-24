import { readCookbook, exportRecipe } from './recipes/read'
import { writeRecipe } from './recipes/write'
import { groceryDestinations } from './groceries/recipe-items'
import { readCalendar } from './calendar/read'
import { writeCalendar } from './calendar/write'
import { readGroceries, grocerySummary } from './groceries/read'
import { readTasks, readHistory, taskSummary } from './tasks/read'
import { writeTask } from './tasks/write'
import { write } from './groceries/write'
import { getCookie } from 'hono/cookie'
import { Hono } from 'hono'
import { apiError, health } from '../contracts/health'

import { Problem, type AppEnv } from './http'
import { cookieName, authorize, logout, revokeDisplays, sessionInfo } from './session'
import { localSession } from './demo'
declare const __LOCAL_DEMO__: boolean
const app = new Hono<AppEnv>()

app.use('*', async (c, next) => {
  c.header(
    'Cache-Control',
    c.req.path.startsWith('/api/auth/') ||
      c.req.path.startsWith('/api/groceries') ||
      c.req.path.startsWith('/api/tasks') ||
      c.req.path.startsWith('/api/calendar') ||
      c.req.path.startsWith('/api/recipes')
      ? 'private, no-store'
      : 'no-store',
  )
  c.header('X-Content-Type-Options', 'nosniff')
  await next()
})

// Only a synthetic readiness probe is public. Never read household records here.
app.get('/api/health', async (c) => {
  await c.env.DB.prepare(
    'SELECT h.time_zone, s.id, l.id, i.id, o.attempt FROM households h, sessions s, grocery_lists l, grocery_items i, grocery_operations o, tasks t, task_instances ti, task_actions ta, task_operations top, calendar_events ce, calendar_exceptions cx, calendar_operations co, recipes r, recipe_operations ro LIMIT 0',
  ).all()
  return c.json(health.parse({ status: 'ready' }))
})

if (__LOCAL_DEMO__) app.post('/api/local/session', localSession)
app.get('/api/auth/status', async (c, next) => {
  if (!getCookie(c, cookieName)) return c.json(null)
  await next()
})
app.use('/api/auth/*', authorize)
app.get('/api/auth/status', sessionInfo)
app.get('/api/auth/session', sessionInfo)
app.post('/api/auth/logout', logout)
app.post('/api/auth/revoke-displays', revokeDisplays)

app.use('/api/groceries/*', authorize)
app.get('/api/groceries', (c) => readGroceries(c))
app.get('/api/groceries/export', (c) => readGroceries(c, true))
app.get('/api/groceries/summary', grocerySummary)
app.get('/api/groceries/destinations', groceryDestinations)
for (const resource of ['lists', 'items'] as const) {
  const path = '/api/groceries/' + resource
  app.post(path, (c) => write(c, resource))
  app.patch(path + '/:id', (c) => write(c, resource))
  app.delete(path + '/:id', (c) => write(c, resource))
}
app.use('/api/tasks/*', authorize)
app.get('/api/tasks', readTasks)
app.get('/api/tasks/history', readHistory)
app.get('/api/tasks/summary', taskSummary)
app.post('/api/tasks/changes', writeTask)
app.use('/api/calendar/*', authorize)
app.get('/api/calendar', (c) => readCalendar(c))
app.get('/api/calendar/upcoming', (c) => readCalendar(c, true))
app.post('/api/calendar/changes', writeCalendar)
app.use('/api/recipes/*', authorize)
app.get('/api/recipes', readCookbook)
app.get('/api/recipes/:id/export/:format', exportRecipe)
app.post('/api/recipes/changes', writeRecipe)
app.notFound((c) =>
  c.json(
    apiError.parse({
      error: { code: 'not_found', message: 'Unknown endpoint.', requestId: crypto.randomUUID() },
    }),
    404,
  ),
)
app.onError((error, c) =>
  error instanceof Problem
    ? c.json(
        apiError.parse({
          error: { code: error.code, message: error.message, requestId: crypto.randomUUID() },
        }),
        error.status,
      )
    : c.json(
        apiError.parse({
          error: {
            code: 'unavailable',
            message: 'Service unavailable.',
            requestId: crypto.randomUUID(),
          },
        }),
        503,
      ),
)

export default app
