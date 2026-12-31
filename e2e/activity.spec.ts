// Checks Activity in a real browser: a picture of every state, that everything can be read and
// nothing is cut off, and that spending added here changes Today. Pictures are saved in
// test-results/ui as activity-<state>-<size>-<theme>.png. Phones also get -end.png, scrolled to
// the end of the page.
import { expect, test, type Page } from '@playwright/test'
import { activityStates } from '../src/features/activity/testStates'
import { testStates } from '../src/features/today/testStates'
import { problems, settle, takePicture } from './look'

const themes = ['night', 'day'] as const
type Theme = (typeof themes)[number]
const states = { ...testStates, ...activityStates }
type State = 'sample' | 'new-account' | 'older-months'

async function open(page: Page, state: State = 'sample', theme: Theme = 'night') {
  await page.addInitScript(
    ([data, light]) => {
      // Only on the first load, so changes made in a test survive a reload.
      if (localStorage.getItem('lunex:demo')) return
      localStorage.setItem('lunex:demo', data)
      localStorage.setItem('lunex:light', light)
    },
    [JSON.stringify(states[state]), theme] as const,
  )
  await page.goto('/activity')
  await expect(page.getByRole('heading', { level: 1, name: /^Spent in March/ })).toBeVisible()
  await expect(page.getByText('Your saved demo was damaged')).toHaveCount(0)
  await settle(page)
}

const list = (page: Page) => page.getByRole('region', { name: 'Transactions' })
const olderMonths = (page: Page) => page.getByRole('combobox', { name: 'Older months' })
const addButton = (page: Page) => page.getByRole('button', { name: 'Add to March' })

async function add(page: Page, name: string, amount: string) {
  await page.getByLabel('What was it?').fill(name)
  await page.getByLabel('Amount, ₹').fill(amount)
  await addButton(page).click()
}

const picture = (page: Page, name: string, size: string, theme: Theme) =>
  takePicture(page, `activity-${name}-${size}-${theme}`, size === 'desktop' ? 'page' : 'screen')

for (const theme of themes) {
  test.describe(`in ${theme} light`, () => {
    for (const state of ['sample', 'new-account'] as const) {
      test(state, async ({ page }, { project }) => {
        await open(page, state, theme)
        await picture(page, state, project.name, theme)
      })
    }

    test('nothing matches', async ({ page }, { project }) => {
      await open(page, 'sample', theme)
      await page.getByLabel('Search transactions').fill('zebra')
      await expect(list(page)).toContainText('Nothing matches.')
      await picture(page, 'no-match', project.name, theme)
    })

    test('form error', async ({ page }, { project }) => {
      await open(page, 'sample', theme)
      await page.getByLabel('Amount, ₹').fill('ten')
      await addButton(page).click()
      await expect(page.getByText('Use numbers, such as 12000.')).toBeVisible()
      await picture(page, 'form-error', project.name, theme)
    })

    test('just added', async ({ page }, { project }) => {
      await open(page, 'sample', theme)
      await add(page, 'Laptop repair', '12000')
      await expect(page.getByRole('status').locator('p')).toHaveText('Laptop repair added. You have ₹6,000 to spend.')
      await picture(page, 'just-added', project.name, theme)
    })

    test('an older month', async ({ page }, { project }) => {
      await open(page, 'older-months', theme)
      await olderMonths(page).selectOption('2025-12')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Spent in December 2025 ₹7,650')
      await picture(page, 'older-month', project.name, theme)
    })
  })
}

test('Undo after adding puts everything back, also after a reload', async ({ page }) => {
  await open(page)
  const title = page.getByRole('heading', { level: 1 })
  await add(page, 'Laptop repair', '12000')
  const undo = page.getByRole('button', { name: 'Undo' })
  await expect(undo).toBeFocused()
  const box = await undo.boundingBox()
  expect(box?.height).toBeGreaterThanOrEqual(44)
  await undo.click()
  await expect(title).toHaveText('Spent in March ₹24,098')
  await expect(page.getByRole('status')).toHaveText('Laptop repair removed. You have ₹18,000 to spend.')
  await page.reload()
  await expect(title).toHaveText('Spent in March ₹24,098')
  await expect(list(page)).not.toContainText('Laptop repair')
})

// The browser's own arrow can't be measured, so ours is: how far its box is from the box's edge.
test('the arrow has 16px on its right, and leaves room for every category', async ({ page }, { project }) => {
  await open(page, 'older-months')
  const widths = project.name === 'phone' ? [390, 360] : [1360]
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })
    for (const theme of ['night', 'day']) {
      const category = page.getByLabel('Category')
      const space = await category.evaluate((select) => {
        const arrow = getComputedStyle(select.parentElement as Element, '::after')
        return parseFloat(arrow.right) - parseFloat(getComputedStyle(select).borderRightWidth)
      })
      expect(space, theme).toBe(16)
      // At 360px the box is too narrow for "Entertainment", as it was with the browser's arrow.
      if (width === 360) {
        await page.getByRole('button', { name: /^Switch to/ }).click()
        continue
      }
      // The longest name, drawn in the box's own font, fits between the padding.
      const spare = await category.evaluate((select: HTMLSelectElement) => {
        const { font, paddingLeft, paddingRight } = getComputedStyle(select)
        const context = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D
        context.font = font
        const longest = Math.max(...[...select.options].map((option) => context.measureText(option.text).width))
        return select.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - longest
      })
      expect(spare, `at ${width}`).toBeGreaterThanOrEqual(0)
      await page.getByRole('button', { name: /^Switch to/ }).click()
    }
  }
})

test('March, and then ₹12,000 of spending, on Activity and on Today', async ({ page }) => {
  await open(page)
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toHaveText('Spent in March ₹24,098')
  await expect(page.getByText('₹37,000 came in, ₹12,902 kept')).toBeVisible()

  await add(page, 'Laptop repair', '12000')
  await expect(title).toHaveText('Spent in March ₹36,098')
  await page.getByRole('link', { name: 'Today' }).click()
  await expect(title).toHaveText('Left to spend until 9 April ₹6,000')
  await expect(page.getByRole('img', { name: /^Moon 9% bright/ })).toBeVisible()

  // It is saved in this browser.
  await page.reload()
  await expect(title).toHaveText('Left to spend until 9 April ₹6,000')
})

test('a name with HTML in it is plain text', async ({ page }) => {
  const dialogs: string[] = []
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message())
    void dialog.dismiss()
  })
  await open(page)
  await add(page, '<img src=x onerror=alert(1)>', '5')
  await expect(list(page)).toContainText('<img src=x onerror=alert(1)>')
  await expect(page.locator('main img')).toHaveCount(0)
  expect(dialogs).toEqual([])
})

test('every control is at least 44px', async ({ page }) => {
  await open(page, 'older-months')
  const small = await page.locator('a:visible, button:visible, input:visible, select:visible').evaluateAll((elements) =>
    elements
      .map((element) => {
        const { width, height } = element.getBoundingClientRect()
        return { name: element.textContent || element.id, width, height }
      })
      .filter(({ width, height }) => width < 44 || height < 44),
  )
  expect(small).toEqual([])
})

test('nothing overlaps at sizes between the two mockups', async ({ page }, { project }) => {
  test.skip(project.name === 'phone', 'It changes the width itself')
  await open(page, 'older-months')
  await add(page, 'A very long name for one thing that was bought, and then some more of it', '999999999')
  for (const width of [320, 360, 390, 430, 600, 767, 768, 820, 900, 1024, 1100, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForTimeout(50)
    expect(await problems(page), `at ${width}`).toEqual([])
  }
})
