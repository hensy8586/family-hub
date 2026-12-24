import { withoutNewApis } from './compatibility'
import { test, expect } from '@playwright/test'

test('navigation and touch targets at representative widths', async ({
  browser,
  browserName,
  baseURL,
}, testInfo) => {
  const sizes =
    browserName === 'firefox'
      ? ([
          [1280, 800],
          [1440, 900],
        ] as const)
      : ([
          [320, 568],
          [390, 844],
          [768, 1024],
          [1024, 768],
          [1280, 800],
          [1440, 900],
        ] as const)
  for (const [width, height] of sizes) {
    const hasTouch = width <= 1024
    const page = await browser.newPage({ baseURL, viewport: { width, height }, hasTouch })
    try {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      if (width === 768) {
        // Exercise the real bundle with selected modern APIs missing, as in FH-01.
        await page.addInitScript(withoutNewApis)
      }
      await page.goto('/')
      const nav = page.getByRole('navigation')
      await expect(nav.getByRole('link')).toHaveCount(5)
      await expect(page.getByRole('button', { name: /Connected/ })).toBeVisible()
      await expect(nav.getByText('Home')).toHaveAttribute('aria-current', 'page')
      await expect(page.locator('main img')).toHaveCount(5)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const small = await page
        .locator('nav a,header button,main a,footer>button')
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => {
              const rect = node.getBoundingClientRect()
              return rect.height < 44 || rect.width < 44
            })
            .map((node) => node.outerHTML),
        )
      expect(small).toEqual([])
      await page.screenshot({ path: testInfo.outputPath('home-' + width + '.png') })
      const recipes = page.getByRole('main').getByRole('link', { name: 'Recipes' })
      if (hasTouch) await recipes.tap()
      else await recipes.click()
      await expect(page.getByRole('heading', { name: 'Recipes' })).toBeVisible()
      await expect(page.getByRole('main')).toBeFocused()
      await page.reload()
      await expect(page).toHaveTitle('Recipes · Family Hub')
      await nav.getByRole('link', { name: 'Home', exact: true }).click()
      for (const name of ['Tasks', 'Groceries', 'Calendar', 'Home']) {
        const destination = nav.getByRole('link', { name })
        if (hasTouch) await destination.tap()
        else await destination.click()
        await expect(destination).toHaveAttribute('aria-current', 'page')
        await expect(page).toHaveTitle(name + ' · Family Hub')
      }
      if (hasTouch) {
        const status = page.getByRole('button', { name: /Connected/ })
        await status.scrollIntoViewIfNeeded()
        await status.tap({ timeout: 2500 })
        if (width === 768) {
          const panel = page.getByRole('region', { name: 'Local preview' })
          await expect(panel).toBeVisible()
          await panel.getByText('Check again').tap()
          await expect(panel.getByRole('status')).toContainText('connected')
          await status.tap()
          await expect(panel).toBeHidden()
        } else await page.getByRole('button', { name: 'Close' }).tap()
        await expect(page.getByRole('dialog')).toBeHidden()
      }
      expect(errors).toEqual([])
    } finally {
      await page.close()
    }
  }
})

test('keyboard skip, theme, failed probe, retry and focus return', async ({
  page,
  browserName,
}, testInfo) => {
  await page.route('**/api/health', (route) => route.fulfill({ status: 503, json: {} }), {
    times: 1,
  })
  await page.goto('/')
  const status = page.getByRole('button', { name: /Local preview/ })
  await expect(status).toContainText('Unavailable')
  // macOS WebKit defaults to Option-Tab for links.
  const linksShortcut =
    browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'
  await page.keyboard.press(linksShortcut)
  await expect(page.getByText('Skip to content')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await page.getByRole('button', { name: /dark theme/ }).click()
  await expect(page.getByRole('button', { name: /light theme/ })).toBeVisible()
  await status.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Local preview' })
  await expect(dialog.getByRole('status')).toContainText('Couldn’t reach')
  await page.screenshot({ path: testInfo.outputPath('night-dialog.png') })
  await dialog.getByText('Check again').click()
  await expect(dialog.getByRole('status')).toContainText('connected')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(status).toBeFocused()
  await expect(status).toContainText('Connected')
})

test('enlarged text reflows on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  const status = page.getByRole('button', { name: /Connected/ })
  await expect(status).toBeVisible()
  const overflow = await page
    .locator('html, .bar, nav a, .space span, .welcome div')
    .evaluateAll((nodes) => nodes.some((node) => node.scrollWidth > node.clientWidth + 1))
  expect(overflow).toBe(false)
  await status.click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('SPA fallback never hides API errors on direct navigation', async ({ page }) => {
  await page.goto('/missing')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  for (const path of ['/api', '/api/missing']) {
    const response = await page.goto(path)
    expect(response?.status()).toBe(404)
    expect(response?.headers()['content-type']).toContain('application/json')
    expect(response?.headers()['cache-control']).toBe('no-store')
    expect(await response?.json()).toEqual({
      error: { code: 'not_found', message: 'Unknown endpoint.', requestId: expect.any(String) },
    })
  }
})
