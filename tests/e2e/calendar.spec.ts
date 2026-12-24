import { test, expect, type Page } from '@playwright/test'
import { setup } from '../worker'
import { withoutNewApis } from './compatibility'
import { householdDate, shiftDate } from '../../src/domain/task-dates'
import { eventSaved } from '../../src/contracts/calendar'

type House = Awaited<ReturnType<typeof setup>>
type Shopper = Awaited<ReturnType<House['client']>>
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function open(page: Page, house: House, user: Shopper, view = 'Month', date?: string) {
  await page.route('**/api/**', async (route) => {
    const entry = route.request()
    const response = await house.mf.dispatchFetch(entry.url(), {
      method: entry.method(),
      headers: { ...entry.headers(), cookie: user.cookie },
      body: entry.postData() ?? undefined,
    })
    await route.fulfill({
      status: response.status,
      headers: { 'content-type': 'application/json' },
      body: await response.text(),
    })
  })
  await page.goto('/calendar?' + new URLSearchParams({ view, ...(date ? { date } : {}) }))
  await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible()
  await expect(page.getByText('Synced', { exact: true })).toBeVisible()
}

test('creates an important date and agrees across views, task links and Home', async ({
  page,
  browser,
  baseURL,
}, info) => {
  let release = async () => {}
  const phone = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
  try {
    const house = await setup((done) => {
      release = done
    })
    const a = await house.client('Alex'),
      b = await house.client('Sam')
    const date = householdDate(new Date(), 'America/Chicago')
    await page.setViewportSize({ width: 1440, height: 900 })
    await phone.addInitScript(withoutNewApis)
    const created = await a.request('tasks/changes', 'POST', {
      type: 'create',
      task: {
        title: 'Bake cake',
        notes: '',
        category: '',
        assigneeId: null,
        priority: 'normal',
        dueDate: date,
        recurrence: null,
        step: 1,
        untilDate: null,
      },
    })
    expect(created.status).toBe(201)
    await open(page, house, a, 'Month', date)
    await open(phone, house, b, 'Agenda', date)
    await button(page, 'New event').click()
    await page.getByRole('textbox', { name: 'Event title', exact: true }).fill('阿姨’s birthday')
    await page.getByLabel('Event category').selectOption('Birthday')
    await page.getByLabel('Last day', { exact: true }).fill(shiftDate(date, 1))
    await button(page, 'Create event').click()
    await expect(
      page.getByRole('button', { name: /阿姨’s birthday ·|阿姨’s birthday All day/ }),
    ).toBeVisible()
    await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(phone.getByRole('button', { name: /阿姨’s birthday/ })).toHaveCount(2)
    await button(page, 'Week').click()
    const day = page.getByRole('link', { name: /Bake cake/ })
    await expect(day).toHaveCount(1)
    await expect(page.getByRole('button', { name: /阿姨’s birthday/ }).first()).toBeVisible()
    await day.click()
    await expect(page.getByRole('checkbox', { name: 'Bake cake', exact: true })).toBeVisible()
    await page.getByRole('checkbox', { name: 'Bake cake', exact: true }).click()
    await expect(page.getByText('Task completed.')).toBeVisible()
    await phone.getByRole('navigation').getByText('Home').tap()
    const important = phone.getByRole('region', { name: 'Important dates' })
    await expect(important.getByRole('link', { name: /阿姨’s birthday/ })).toBeVisible()
    await important.getByRole('link', { name: /阿姨’s birthday/ }).tap()
    await expect(phone.getByRole('region', { name: 'Event details' })).toBeVisible()
    await button(phone, 'Close details').tap()
    await expect(phone.getByRole('link', { name: /Bake cake Completed task/ })).toBeVisible()
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1440, 900],
    ] as const) {
      await phone.setViewportSize({ width, height })
      const view = width < 500 ? 'Agenda' : width === 768 ? 'Week' : 'Month'
      await button(phone, view).tap()
      await expect(button(phone, view)).toHaveAttribute('aria-pressed', 'true')
      await expect(
        phone.locator(
          view === 'Week'
            ? '.calendar-week'
            : view === 'Month'
              ? '.calendar-month-layout'
              : '.calendar-agenda',
        ),
      ).toBeVisible()
      await expect(phone.getByText('Synced', { exact: true })).toBeVisible()
      expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      await phone.screenshot({ path: info.outputPath('calendar-' + width + '.png') })
    }
  } finally {
    await page.unrouteAll({ behavior: 'wait' })
    await phone.unrouteAll({ behavior: 'wait' })
    await phone.close()
    await release()
  }
})

test('moves and cancels a recurring appointment and leaves its siblings intact', async ({
  page,
}) => {
  let release = async () => {}
  try {
    const house = await setup((done) => {
      release = done
    })
    const user = await house.client('Alex')
    const span = {
      kind: 'timed',
      start: '2026-03-01T09:00',
      end: '2026-03-01T10:00',
      zone: 'America/Chicago',
    }
    const created = await user.request('calendar/changes', 'POST', {
      type: 'create',
      event: {
        title: 'Clinic',
        description: '',
        location: '',
        category: 'Appointment',
        important: false,
        span,
        repeat: { frequency: 'weekly', step: 1, until: null },
      },
    })
    eventSaved.parse(await created.json())
    await open(page, house, user, 'Agenda', '2026-03-08')
    const appointments = page.getByRole('button', { name: /Clinic/ })
    await expect(appointments).toHaveCount(2)
    await appointments.first().click()
    await button(page, 'Edit this occurrence').click()
    await page.getByLabel('Starts', { exact: true }).fill('2026-03-09T11:00')
    await page.getByLabel('Ends', { exact: true }).fill('2026-03-09T12:00')
    await button(page, 'Save changes').click()
    await expect(page.getByText('Event saved.')).toBeVisible()
    const monday = page.getByRole('region', { name: 'Monday, March 9' })
    await expect(monday.getByRole('button', { name: /Clinic/ })).toContainText('11:00 AM')
    const sunday = page.getByRole('region', { name: 'Sunday, March 15' })
    await expect(sunday.getByRole('button', { name: /Clinic/ })).toContainText('9:00 AM')
    await monday.getByRole('button', { name: /Clinic/ }).click()
    await button(page, 'Cancel this occurrence').click()
    await button(page, 'Confirm removal').click()
    await expect(appointments).toHaveCount(1)
    await expect(sunday.getByRole('button', { name: /Clinic/ })).toBeVisible()
    await button(page, 'Next range').click()
    await expect(page.getByRole('button', { name: /Clinic/ }).first()).toBeVisible()
    await button(page, 'Today').click()
    await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible()
    await expect(page.getByText('Synced', { exact: true })).toBeVisible()
  } finally {
    await page.unrouteAll({ behavior: 'wait' })
    await release()
  }
})
