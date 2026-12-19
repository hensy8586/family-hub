import { defineConfig, bindings } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'family-hub',
    compatibilityDate: '2026-12-16',
    entrypoint: './src/worker/index.ts',
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api', '/api/*'] },
    env: { DB: bindings.d1({ id: '00000000-0000-4000-8000-000000000001' }) },
  },
})
