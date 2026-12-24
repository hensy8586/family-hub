import { test, expect, type Page } from '@playwright/test'
import { setup } from '../worker'
import { withoutNewApis } from './compatibility'
import { recipeSaved } from '../../src/contracts/recipes'
import { eggs, pancakes } from '../recipe-fixtures'

type House = Awaited<ReturnType<typeof setup>>
type Shopper = Awaited<ReturnType<House['client']>>
async function open(page: Page, house: House, user: Shopper) {
  const network = { dropTransfer: false }
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const response = await house.mf.dispatchFetch(request.url(), {
      method: request.method(),
      headers: { ...request.headers(), cookie: user.cookie },
      body: request.postData() ?? undefined,
    })
    const body = await response.text()
    if (network.dropTransfer && request.postDataJSON()?.type === 'transfer') {
      network.dropTransfer = false
      await route.abort()
      return
    }
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body,
    })
  })
  await page.goto('/recipes')
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  return network
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const textbox = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })

test('finds and scales a mixed-language recipe, then retries one grocery transfer', async ({
  page,
  browser,
  baseURL,
}, info) => {
  let dispose = async () => {}
  const phone = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
  try {
    const house = await setup((clean) => {
      dispose = clean
    })
    const a = await house.client('Alex'),
      b = await house.client('Sam')
    await b.create('lists', { name: 'Market' })
    for (const recipe of [eggs, pancakes]) {
      recipeSaved.parse(
        await (await a.request('recipes/changes', 'POST', { type: 'create', recipe })).json(),
      )
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page, house, a)
    const network = await open(phone, house, b)
    await phone.addInitScript(withoutNewApis)
    await phone.reload()
    await expect(phone.getByRole('heading', { name: 'Family cookbook' })).toBeVisible()
    await page.screenshot({ path: info.outputPath('collection.png') })
    await phone.getByRole('searchbox', { name: 'Search recipes' }).fill('葱花')
    await expect(phone.getByRole('link', { name: /Buttermilk pancakes/ })).toHaveCount(0)
    await phone.getByRole('link', { name: /番茄炒蛋/ }).tap()
    await button(phone, 'Increase servings').tap()
    await button(phone, 'Increase servings').tap()
    await expect(phone.locator('.ingredient-list')).toContainText('2¼ 汤匙')
    await expect(phone.locator('.ingredient-list')).toContainText('适量')
    await button(phone, 'Reset').tap()
    await expect(phone.locator('.ingredient-list')).toContainText('1.5 汤匙')
    await button(phone, 'Increase servings').tap()
    await button(phone, 'Increase servings').tap()
    await button(phone, 'Send to groceries').tap()
    const preview = phone.getByRole('region', { name: 'Grocery transfer' })
    await expect(preview.getByRole('combobox', { name: 'Destination list' })).toHaveValue(/.+/)
    await expect(preview.getByRole('checkbox', { name: /葱花/ })).not.toBeChecked()
    await preview.getByRole('checkbox', { name: /葱花/ }).check()
    await preview.getByRole('checkbox', { name: /Garlic/ }).uncheck()
    await expect(preview).toContainText('Preview for 6 servings')
    network.dropTransfer = true
    await button(phone, 'Add 5 to list').tap()
    await expect(phone.getByRole('alert')).toContainText('Save unconfirmed')
    await button(phone, 'Retry save').tap()
    await expect(preview.getByRole('link', { name: 'View list' })).toBeVisible()
    await expect(button(phone, 'Add 5 to list')).toHaveCount(0)
    expect((await b.board()).items).toHaveLength(5)
    await preview.getByRole('link', { name: 'View list' }).tap()
    await expect(phone.getByRole('checkbox', { name: '葱花', exact: true })).toBeVisible()
    await phone.getByRole('navigation').getByText('Recipes').tap()
    await phone.getByRole('link', { name: /番茄炒蛋/ }).tap()
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1440, 900],
    ] as const) {
      await phone.setViewportSize({ width, height })
      expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      await phone.screenshot({ path: info.outputPath('recipe-' + width + '.png'), fullPage: true })
    }
  } finally {
    await page.unrouteAll({ behavior: 'wait' })
    await phone.unrouteAll({ behavior: 'wait' })
    await phone.close()
    await dispose()
  }
})

test('imports, duplicates, reorders and removes a recipe across sessions', async ({
  page,
  browser,
  baseURL,
}) => {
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
    const a = await house.client('Alex'),
      b = await house.client('Sam')
    await open(page, house, a)
    await open(tablet, house, b)
    await button(page, 'New recipe').click()
    await textbox(page, 'Recipe title').fill('Family porridge')
    await textbox(page, 'Ingredient 1 name').fill('Rice')
    await textbox(page, 'Ingredient 1 quantity').fill('1/3')
    await textbox(page, 'Step 1 instructions').fill('Simmer until tender.')
    await button(page, 'Create recipe').click()
    await expect(page.getByRole('heading', { name: 'Family porridge', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'All recipes' }).click()
    await button(page, 'Import JSON').click()
    const file = page.getByLabel('Recipe JSON file')
    await file.setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"unknown"}'),
    })
    await expect(page.getByRole('alert')).toContainText('not a supported')
    await file.setInputFiles({
      name: 'pancakes.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ format: 'family-hub/recipe-v1', recipe: pancakes })),
    })
    await expect(
      page.getByRole('heading', { name: 'Buttermilk pancakes', exact: true }),
    ).toBeVisible()
    await button(page, 'Duplicate').click()
    await expect(
      page.getByRole('heading', { name: 'Buttermilk pancakes (copy)', exact: true }),
    ).toBeVisible()
    await button(page, 'Edit recipe').click()
    await textbox(page, 'Recipe title').fill('Weekend pancakes')
    await button(page, 'Move ingredient 2 up').click()
    await button(page, 'Move step 2 up').click()
    await button(page, 'Save changes').click()
    await expect(page.getByRole('heading', { name: 'Weekend pancakes', exact: true })).toBeVisible()
    await expect(page.locator('.ingredient-list li').first()).toContainText('Buttermilk')
    await expect(page.locator('.recipe-instructions li').first()).toContainText(
      'Flip when bubbles form.',
    )
    await tablet.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(tablet.getByRole('link', { name: /Weekend pancakes/ })).toBeVisible()
    await button(page, 'Remove recipe').click()
    await button(page, 'Confirm removal').click()
    await expect(page.getByRole('heading', { name: 'Family cookbook' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Weekend pancakes/ })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Buttermilk pancakes/ })).toBeVisible()
  } finally {
    await page.unrouteAll({ behavior: 'wait' })
    await tablet.unrouteAll({ behavior: 'wait' })
    await tablet.close()
    await dispose()
  }
})
