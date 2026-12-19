import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4181'
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 2,
  use: { baseURL, trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview -- --port 4181 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
  ],
})
