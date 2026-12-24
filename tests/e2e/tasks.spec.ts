import { test, expect, type Page } from '@playwright/test'
import { setup } from '../worker'
import { withoutNewApis } from './compatibility'
import { householdDate, shiftDate } from '../../src/domain/task-dates'
import { taskSaved } from '../../src/contracts/tasks'
import { blankTask } from '../../src/web/features/tasks/TaskEditor'

type House = Awaited<ReturnType<typeof setup>>
async function open(page: Page, house: House, user: Awaited<ReturnType<House['client']>>) {
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const response = await house.mf.dispatchFetch(req.url(), {
      method: req.method(),
      headers: { ...req.headers(), cookie: user.cookie },
      body: req.postData() ?? undefined,
    })
    await route.fulfill({
      status: response.status,
      headers: { 'content-type': 'application/json' },
      body: await response.text(),
    })
  })
  await page.goto('/tasks')
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const check = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true })

test('creates, assigns, completes and reopens across phone and tablet', async ({
  page,
  browser,
  baseURL,
}, info) => {
  let dispose = async () => {}
  const tablet = await browser.newPage({
    baseURL,
    viewport: { width: 768, height: 1024 },
    hasTouch: true,
  })
  try {
    const house = await setup((clean) => {
      dispose = clean
    })
    const alex = await house.client('Alex'),
      sam = await house.client('Sam')
    await tablet.addInitScript(withoutNewApis)
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page, house, alex)
    await open(tablet, house, sam)
    await page.getByLabel('Quick task title').fill('Clean porch')
    await button(page, 'Add').click()
    await expect(check(page, 'Clean porch')).toBeVisible()
    await button(page, 'More options').click()
    await page.getByLabel('Task title', { exact: true }).fill('洗衣 Laundry')
    await page.getByLabel('Assigned to').selectOption('Sam')
    await page.getByLabel('Category', { exact: true }).fill('House')
    await page.getByLabel('Priority', { exact: true }).selectOption('high')
    await button(page, 'Add task').click()
    await expect(check(page, '洗衣 Laundry')).toBeVisible()
    await tablet.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(check(tablet, '洗衣 Laundry')).toBeVisible()
    await button(tablet, 'Filters').tap()
    await tablet.getByLabel('Assignee filter').selectOption('Sam')
    await expect(check(tablet, 'Clean porch')).toHaveCount(0)
    await check(tablet, '洗衣 Laundry').tap()
    await expect(tablet.getByText('Task completed.')).toBeVisible()
    await button(page, 'Refresh').click()
    await expect(check(page, '洗衣 Laundry')).toHaveCount(0)
    await button(page, 'Completed').click()
    await expect(check(page, '洗衣 Laundry')).toBeChecked()
    await check(page, '洗衣 Laundry').click()
    await expect(page.getByText('Task reopened.')).toBeVisible()
    await button(page, 'History').click()
    await expect(page.getByText(/complete · Sam/)).toBeVisible()
    await expect(page.getByText(/reopen · Alex/)).toBeVisible()
    await button(page, 'Open').click()
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width: width!, height: height! })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await page.screenshot({ path: info.outputPath('tasks-' + width + '.png') })
    }
  } finally {
    await tablet.close()
    await dispose()
  }
})
test('moves, skips, restores and splits one recurring task', async ({ page }) => {
  let dispose = async () => {}
  try {
    const house = await setup((clean) => {
      dispose = clean
    })
    const user = await house.client('Alex')
    const start = householdDate(new Date(), 'America/Chicago')
    const task = {
      ...blankTask,
      title: 'Water herbs',
      dueDate: start,
      recurrence: 'weekly' as const,
    }
    const response = await user.request('tasks/changes', 'POST', { type: 'create', task })
    taskSaved.parse(await response.json())
    await open(page, house, user)
    const details = page.getByRole('button', { name: 'Details for Water herbs', exact: true })
    await details.first().click()
    await page.getByLabel('Move this occurrence').fill(shiftDate(start, 1))
    await button(page, 'Move').click()
    await expect(page.getByText('Occurrence moved.')).toBeVisible()
    await details.first().click()
    await button(page, 'Skip this occurrence').click()
    await button(page, 'Confirm skip').click()
    await button(page, 'Skipped').click()
    await details.click()
    await button(page, 'Restore occurrence').click()
    await expect(page.getByText('Occurrence restored.')).toBeVisible()
    await button(page, 'Open').click()
    await details.nth(1).click()
    await button(page, 'This and following').click()
    await page.getByLabel('Task title', { exact: true }).fill('Water balcony herbs')
    await page.getByLabel('Repeat interval').fill('2')
    await button(page, 'Save changes').click()
    await expect(check(page, 'Water herbs')).toHaveCount(1)
    await expect(check(page, 'Water balcony herbs')).not.toHaveCount(0)
  } finally {
    await dispose()
  }
})
