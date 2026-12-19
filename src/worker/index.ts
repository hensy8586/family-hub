import { Hono } from 'hono'
import { apiError, health } from '../contracts/health'

const app = new Hono<{ Bindings: Env }>()

app.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  await next()
})

// Only a synthetic readiness probe is public. Never read household records here.
app.get('/api/health', async (c) => {
  await c.env.DB.prepare('SELECT time_zone FROM households LIMIT 0').all()
  return c.json(health.parse({ status: 'ready' }))
})

app.notFound((c) =>
  c.json(
    apiError.parse({
      error: { code: 'not_found', message: 'Unknown endpoint.', requestId: crypto.randomUUID() },
    }),
    404,
  ),
)
app.onError((_error, c) =>
  c.json(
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
