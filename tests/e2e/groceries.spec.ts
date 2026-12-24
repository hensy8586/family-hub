import { test as base, expect, type Page } from '@playwright/test'
import { setup } from '../worker'
import { withoutNewApis } from './compatibility'

type Fixture = Awaited<ReturnType<typeof setup>>
const test = base.extend<{ house: Fixture }>({
  // Playwright resolves fixture dependencies from this destructuring pattern.
  // eslint-disable-next-line no-empty-pattern
  house: async ({}, use) => {
    let dispose = async () => {}
    try {
      await use(
        await setup((clean) => {
          dispose = clean
        }),
      )
    } finally {
      await dispose()
    }
  },
})

// Only the session is seeded. The actual built Worker handles all API calls.
async function shopper(page: Page, house: Fixture, name: string, display = false) {
  const user = await house.client(name, 'home', display)
  const metrics = { summary: 0, reads: 0, dropNext: false }
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.pathname === '/api/groceries/summary') metrics.summary++
    if (url.pathname === '/api/groceries') metrics.reads++
    const response = await house.mf.dispatchFetch(req.url(), {
      method: req.method(),
      headers: { ...req.headers(), cookie: user.cookie },
      body: req.postData() ?? undefined,
    })
    const body = await response.text()
    if (metrics.dropNext && req.method() === 'POST') {
      metrics.dropNext = false
      await route.abort()
      return
    }
    await route.fulfill({
      status: response.status,
      headers: { 'content-type': 'application/json' },
      body,
    })
  })
  await page.goto('/groceries')
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  return metrics
}
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const row = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true })
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })
async function newList(page: Page, name: string) {
  await click(page, 'New list')
  await field(page, 'List name').fill(name)
  await click(page, 'Create list')
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
}
async function add(page: Page, name: string) {
  await field(page, 'Item name').fill(name)
  await click(page, 'Add')
  await expect(row(page, name)).toBeEnabled()
}
test('two adults shop, resolve a stale draft, move, undo and archive', async ({
  page: a,
  browser,
  baseURL,
  house,
}, info) => {
  const b = await browser.newPage({
    baseURL,
    viewport: { width: 768, height: 1024 },
    hasTouch: true,
  })
  try {
    await a.setViewportSize({ width: 390, height: 844 })
    await b.addInitScript(withoutNewApis)
    await shopper(a, house, 'Alex')
    await newList(a, 'Market')
    await newList(a, 'Store')
    await add(a, 'Milk')
    await expect(field(a, 'Item name')).toBeFocused()
    await add(a, '苹果')
    await shopper(b, house, 'Sam')
    await b.getByRole('button', { name: /Store 2/ }).tap()
    await b.getByRole('button', { name: 'Edit Milk' }).tap()
    await field(b, 'Quantity').fill('2')
    await click(a, 'Edit Milk')
    await field(a, 'Unit').fill('litres')
    await click(a, 'Save')
    await expect(a.getByText('Item saved.')).toBeVisible()
    await click(b, 'Save')
    await expect(b.getByRole('alert')).toContainText('litres')
    await expect(field(b, 'Quantity')).toHaveValue('2')
    await click(b, 'Reapply my changes')
    await expect(row(b, 'Milk')).toContainText('2 litres')
    await row(b, 'Milk').tap()
    await expect(row(b, 'Milk')).toBeChecked()
    await click(b, 'Undo')
    await expect(row(b, 'Milk')).not.toBeChecked()
    await expect(row(b, 'Milk')).toBeEnabled()
    await click(b, 'Edit Milk')
    await b.getByLabel('Move to').selectOption({ label: 'Market' })
    await click(b, 'Save')
    await expect(row(b, 'Milk')).toHaveCount(0)
    await click(a, 'Refresh')
    await expect(row(a, 'Milk')).toHaveCount(0)
    await a.getByRole('button', { name: /Market 1/ }).click()
    await expect(row(a, 'Milk')).toContainText('2 litres')
    await click(a, 'Rename list')
    await field(a, 'List name').fill('Farm shop')
    await click(a, 'Save name')
    await expect(a.getByRole('heading', { name: 'Farm shop' })).toBeVisible()
    await a.screenshot({ path: info.outputPath('shop.png') })
    await click(a, 'Remove list')
    await expect(a.getByRole('group', { name: 'Confirm removal' })).toContainText('1 item')
    await click(a, 'Confirm removal')
    await expect(a.getByRole('heading', { name: 'Store' })).toBeVisible()
    await expect(row(a, '苹果')).toBeVisible()
  } finally {
    await b.close()
  }
})

test('lost reply, retry, filters, offline recovery and check restoration', async ({
  page,
  house,
}) => {
  const state = await shopper(page, house, 'Alex')
  await newList(page, 'Shop')
  await field(page, 'Item name').fill('酸奶 Yogurt')
  await click(page, 'Details')
  await field(page, 'Category').fill('Dairy')
  state.dropNext = true
  await click(page, 'Add')
  await expect(page.getByRole('alert')).toContainText('Save unconfirmed')
  await click(page, 'Retry save')
  await expect(page.getByText('Added to list.')).toBeVisible()
  await expect(row(page, '酸奶 Yogurt')).toHaveCount(1)
  await add(page, 'Bread')
  await click(page, 'Search & filter')
  await page.getByRole('searchbox').fill('奶')
  await expect(row(page, 'Bread')).toHaveCount(0)
  await page.getByRole('searchbox').fill('')
  await page.getByLabel('Category filter').selectOption('Dairy')
  await expect(page.getByRole('checkbox')).toHaveCount(1)
  await page.getByLabel('Status filter').selectOption('done')
  await click(page, 'Clear filters')
  await page.context().setOffline(true)
  await expect(page.getByText(/Offline or unavailable/)).toBeVisible()
  await row(page, 'Bread').click()
  await expect(row(page, 'Bread')).not.toBeChecked()
  await page.context().setOffline(false)
  await click(page, 'Retry save')
  await expect(row(page, 'Bread')).toBeChecked()
  await expect(row(page, 'Bread')).toBeEnabled()
  await row(page, 'Bread').click()
  await expect(row(page, 'Bread')).not.toBeChecked()
  await expect(row(page, 'Bread')).toBeEnabled()
  await click(page, 'Edit Bread')
  await click(page, 'Remove item')
  await click(page, 'Confirm removal')
  await expect(row(page, 'Bread')).toHaveCount(0)
})

test('kitchen summary refreshes on schedule and clears on revoke', async ({ page, house }) => {
  const adult = await house.client('Sam')
  const listId = await adult.create('lists', { name: 'Bakery' })
  await page.clock.install()
  const metrics = await shopper(page, house, 'Kitchen', true)
  await expect(page.getByText('Export JSON')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Remove list' })).toHaveCount(0)
  await add(page, 'Rolls')
  await page.getByRole('navigation').getByText('Home').click()
  await expect(page.getByRole('link', { name: 'Bakery · 1' })).toBeVisible()
  const start = metrics.summary
  await adult.create('items', {
    name: 'Bread',
    listId,
    category: '',
    notes: 'private',
    unit: '',
    quantity: '',
  })
  await page.clock.fastForward(31000)
  await expect(page.getByRole('link', { name: 'Bakery · 2' })).toBeVisible()
  expect(metrics.summary - start).toBe(1)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByRole('region', { name: 'Grocery summary' })).toHaveCount(0)
  const paused = metrics.summary
  await page.clock.fastForward(61000)
  expect(metrics.summary).toBe(paused)
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'visibilityState')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByRole('link', { name: 'Bakery · 2' })).toBeVisible()
  await adult.request('auth/revoke-displays', 'POST')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('region', { name: 'Grocery summary' })).toHaveCount(0)
  await page.getByRole('navigation').getByText('Groceries').click()
  await expect(page.getByText('Sign-in is unavailable in this build.')).toBeVisible()
})

test('an archived list cannot silently redirect a draft to a different store', async ({
  page,
  house,
}) => {
  const adult = await house.client('Sam')
  const id = await adult.create('lists', { name: 'First store' })
  await adult.create('lists', { name: 'Second store' })
  await shopper(page, house, 'Alex')
  await page.getByRole('button', { name: /First store 0/ }).click()
  await field(page, 'Item name').fill('山药')
  expect((await adult.request('groceries/lists/' + id, 'DELETE', undefined, 1)).status).toBe(200)
  await click(page, 'Refresh')
  await expect(page.getByText(/Your unsaved item · 山药/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toHaveCount(0)
  await click(page, 'Discard draft and view lists')
  await expect(page.getByRole('heading', { name: 'Second store' })).toBeVisible()
  expect((await adult.board()).items).toEqual([])
})
