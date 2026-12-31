// Checks Plan in a real browser: a picture of every state at every size, sliders with a mouse, touch
// and the arrow keys, that the days can always be seen while dragging, and that nothing jumps.
// Pictures are saved in test-results/ui as plan-<state>-<size>-<theme>.png. Phones also get
// -end.png, scrolled to the end of the page.
import { expect, test, type Page } from '@playwright/test'
import { type PlanState, planStates } from '../src/features/plan/testStates'
import { problems, settle, takePicture } from './look'
import { measureText } from './readable'

const themes = ['night', 'day'] as const
type Theme = (typeof themes)[number]

const phones = [
  [390, 844],
  [390, 664],
  [360, 660],
] as const

async function open(page: Page, state: PlanState = 'sample', theme: Theme = 'night') {
  await page.addInitScript(
    ([data, light]) => {
      // Only on the first load, so changes made in a test survive a reload.
      if (localStorage.getItem('lunex:demo')) return
      localStorage.setItem('lunex:demo', data)
      localStorage.setItem('lunex:light', light)
    },
    [JSON.stringify(planStates[state]), theme] as const,
  )
  await page.goto('/plan')
  await expect(page.getByRole('heading', { level: 1, name: /lasts|plan yet/ })).toBeVisible()
  await expect(page.getByText('Your saved demo was damaged')).toHaveCount(0)
  await settle(page)
}

const title = (page: Page) => page.getByRole('heading', { level: 1 })
const slider = (page: Page, name: string) => page.getByRole('slider', { name })
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click()

// ---- Pictures ----

const pictures: [name: string, state: PlanState, title: RegExp, choose?: (page: Page) => Promise<void>][] = [
  ['sample', 'sample', /lasts 34 days$/],
  ['as-usual', 'sample', /lasts 91 days$/, (page) => press(page, 'They pay as usual')],
  ['careful', 'sample', /lasts 40 days$/, (page) => press(page, /^Careful/)],
  ['northline-pays', 'sample', /lasts 65 days$/, (page) => page.getByRole('checkbox').check()],
  ['over-94-days', 'over-94', /lasts Over 94 days$/],
  ['no-money', 'no-money', /lasts 0 days$/],
  ['runs-out-first', 'runs-out-first', /lasts 4 days$/],
  ['no-bills', 'no-bills', /lasts Over 94 days$/],
  ['new-account', 'new-account', /Nothing to plan yet$/],
  ['long-names', 'long-names', /lasts 34 days$/],
  ['long-name-pays', 'long-names', /^If only Northline Laboratories .* pays, .*lasts 65 days$/, (page) => page.getByRole('checkbox').check()],
  ['three-late', 'three-late', /lasts 34 days$/],
  [
    'two-clients-pay',
    'three-late',
    /^If only 2 late clients pay, .*days$/,
    async (page) => {
      for (const box of await page.getByRole('checkbox').all()) await box.check()
    },
  ],
]

for (const theme of themes) {
  for (const [name, state, heading, choose] of pictures) {
    for (const [width, height] of [[1360, 900], ...phones] as const) {
      const isDesktop = width === 1360
      const size = isDesktop ? 'desktop' : `${width}x${height}`
      test(`${name} at ${size} in ${theme} light`, async ({ page }, { project }) => {
        test.skip(isDesktop !== (project.name === 'desktop'), 'The other project has this size')
        await page.setViewportSize({ width, height })
        await open(page, state, theme)
        await choose?.(page)
        await page.evaluate(() => scrollTo(0, 0))
        await expect(title(page)).toHaveAccessibleName(heading)
        await takePicture(page, `plan-${name}-${size}-${theme}`, isDesktop ? 'page' : 'screen')
      })
    }
  }

  test(`the saved message in ${theme} light`, async ({ page }, { project }) => {
    await open(page, 'sample', theme)
    await press(page, /^Careful/)
    await press(page, 'Save as my spending')
    await expect(page.getByRole('status')).toContainText('Saved. Your spending is now ₹8,000 a month.')
    await takePicture(page, `plan-saved-${project.name}-${theme}`, project.name === 'desktop' ? 'page' : 'screen')
  })
}

// ---- Sliders ----

/** Where the handle is, and where it would be at `value`. The handle is 16px wide. */
async function handle(page: Page, name: string, value?: number) {
  const input = slider(page, name)
  const box = await input.boundingBox()
  if (!box) throw new Error(`No ${name}`)
  const share = (value ?? Number(await input.inputValue())) / Number(await input.getAttribute('max'))
  return { x: box.x + 8 + share * (box.width - 16), y: box.y + box.height / 2 }
}

test('a slider drags with the mouse, and the number and chart follow before it is let go', async ({ page }) => {
  await open(page)
  await slider(page, 'Food').scrollIntoViewIfNeeded()
  const line = page.locator('[data-line=shown]')
  const before = await line.getAttribute('d')
  const from = await handle(page, 'Food')
  const to = await handle(page, 'Food', 0)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
  await expect(slider(page, 'Food')).toHaveAttribute('aria-valuetext', '₹0')
  expect(await line.getAttribute('d')).not.toBe(before)
  await expect(title(page)).not.toContainText('34 days')
  await page.mouse.up()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lunex:demo') ?? '{}').spending.Food)).toBe(5_000_00)
})

test('a slider moves with the arrow keys', async ({ page }) => {
  await open(page)
  const food = slider(page, 'Food')
  await food.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(food).toHaveAttribute('aria-valuetext', '₹4,900')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowRight')
  await expect(food).toHaveAttribute('aria-valuetext', '₹5,100')
  await page.keyboard.press('Home')
  await expect(food).toHaveAttribute('aria-valuetext', '₹0')
  await expect(page.getByText(/^Spending ₹5,000 less a month adds/)).toBeVisible()
})

for (const [width, height] of phones) {
  test(`the days can be seen while any slider is dragged by touch at ${width}x${height}`, async ({ page }, { project }) => {
    test.skip(project.name === 'desktop', 'Phones only')
    await page.setViewportSize({ width, height })
    await open(page)
    const chrome = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
      chrome.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    let drags = 0
    // Every place the page can be scrolled to, and every slider that can be touched there.
    for (let y = 0; ; y = Math.min(end, y + 60)) {
      await page.evaluate((to) => scrollTo(0, to), y)
      await settle(page)
      for (const name of ['Food', 'Transport', 'Entertainment', 'Shopping']) {
        const from = await handle(page, name)
        const canTouch = await slider(page, name).evaluate(
          (input, at) => document.elementFromPoint(at.x, at.y) === input,
          from,
        )
        if (!canTouch) continue
        const value = await slider(page, name).inputValue()
        const to = await handle(page, name, Number(value) > 400_000 ? 100_000 : 700_000)
        await touch('touchStart', [from])
        for (const part of [0.3, 0.6, 1]) {
          await touch('touchMove', [{ x: from.x + (to.x - from.x) * part, y: from.y }])
        }
        expect(await slider(page, name).inputValue(), `${name} at scroll ${y}`).not.toBe(value)
        // Still touching. Either the big number or the bar is whole, on the screen and up to date.
        const { seen, wanted } = await page.evaluate(() => {
          const number = [...document.querySelectorAll('h1 > span')].at(-1) as HTMLElement
          const bar = document.querySelector('[class*=bar_][aria-hidden]')
          const isWhole = (element: Element) => {
            const { top, bottom } = element.getBoundingClientRect()
            return top >= -element.clientHeight / 10 && bottom <= innerHeight
          }
          const seen = [number, bar].filter((e) => e !== null && isWhole(e)).map((e) => e?.textContent ?? '')
          return { seen, wanted: number.textContent ?? '' }
        })
        expect(seen.length, `${name} at scroll ${y}`).toBeGreaterThan(0)
        for (const text of seen) expect(text).toContain(wanted)
        await touch('touchEnd', [])
        // The page did not move under the finger.
        expect(await page.evaluate(() => scrollY)).toBe(y)
        drags++
      }
      if (y >= end) break
    }
    console.log(`${width}x${height}: ${drags} drags, the days were always on the screen`)
    expect(drags).toBeGreaterThanOrEqual(8)
  })
}

test('the chart keeps up with a drag on a computer four times slower', async ({ page }) => {
  await open(page, 'three-late')
  const chrome = await page.context().newCDPSession(page)
  await chrome.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  // Moves the slider 60 times, one step for each frame, and times how long the page takes to change.
  const { times, isLive } = await page.evaluate(async () => {
    const input = document.querySelector('input[type=range]') as HTMLInputElement
    const line = document.querySelector('[data-line=shown]') as SVGPathElement
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const times: number[] = []
    let isLive = true
    for (let n = 0; n < 60; n++) {
      await new Promise(requestAnimationFrame)
      const before = line.getAttribute('d')
      const start = performance.now()
      setValue?.call(input, String((n % 2 ? 80 : 0) * 10_000 + (n % 10) * 10_000 * (n % 2 ? -1 : 1)))
      input.dispatchEvent(new Event('input', { bubbles: true }))
      times.push(performance.now() - start)
      isLive &&= line.getAttribute('d') !== before
    }
    return { times: times.sort((a, b) => a - b), isLive }
  })
  const [middle = 0, slow = 0] = [times[30], times[57]]
  console.log(`one step of a drag, 4x slower: usually ${middle.toFixed(1)}ms, slowest 5% ${slow.toFixed(1)}ms`)
  // The new line is there straight after the event, so the very next frame shows it.
  expect(isLive).toBe(true)
  expect(middle).toBeLessThan(16)
})

// ---- Nothing jumps ----

test('sliders, boxes and messages never move the page', async ({ page }) => {
  await open(page)
  const places = (skip = '[role=status], [aria-live]') =>
    page.evaluate((skipped) => {
      const spots = [...document.querySelectorAll('main h1, main svg, main input, main button, main section, main p')]
        // The message is not part of the page under it.
        .filter((e) => e.checkVisibility() && !e.closest(skipped))
      const boxes = spots.map((e) => {
        const { x, y, height } = e.getBoundingClientRect()
        return [e.tagName, x, Math.round(y + scrollY), Math.round(height)].join(' ')
      })
      return [document.documentElement.scrollHeight, ...boxes]
    }, skip)
  const before = await places()
  await slider(page, 'Food').focus()
  for (let n = 0; n < 50; n++) {
    await page.keyboard.press('ArrowLeft')
    if (n % 5 === 0) expect(await places(), `step ${n}`).toEqual(before)
  }
  await press(page, 'They pay as usual')
  expect(await places()).toEqual(before)
  // Ticking makes one button of the switch wider, which is meant to happen.
  const outsideSwitch = () => places('[role=status], [aria-live], [aria-label="Who pays"]')
  const beforeTick = await outsideSwitch()
  await page.getByRole('checkbox').check()
  expect(await outsideSwitch()).toEqual(beforeTick)
  await page.getByRole('checkbox').uncheck()
  expect(await places()).toEqual(before)
  await press(page, 'Save as my spending')
  await expect(page.getByRole('status').getByRole('button', { name: 'Undo' })).toBeFocused()
  expect(await places()).toEqual(before)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('Undone. Your spending is ₹11,500 a month again.')
  expect(await places()).toEqual(before)
})

test('a very long name is cut on its own, and the page does not move', async ({ page }, { project }) => {
  if (project.name === 'phone') await page.setViewportSize({ width: 360, height: 660 })
  await open(page, 'long-names')
  const top = async () => (await page.locator('[data-line=shown]').boundingBox())?.y
  const before = await top()
  await page.getByRole('checkbox').check()
  await page.evaluate(() => scrollTo(0, 0))
  expect(await top()).toBe(before)
  const label = page.locator('h1 [class*=oneLine]')
  // One line, inside the screen, with every word around the name still whole.
  expect((await label.boundingBox())?.height).toBe(24)
  const parts = await label.locator('> span:visible').evaluateAll((spans) =>
    spans.map((span) => ({
      text: span.textContent ?? '',
      isWhole: span.scrollWidth <= span.clientWidth,
      right: span.getBoundingClientRect().right,
    })),
  )
  const last = parts.at(-1)
  expect(parts.filter(({ isWhole }) => !isWhole).every(({ text }) => text.startsWith('Northline'))).toBe(true)
  expect(last?.text).toBe(project.name === 'phone' ? ' pays, money lasts' : ' pays, your money lasts')
  expect(last?.right).toBeLessThanOrEqual(await page.evaluate(() => innerWidth))
})

test('the contrast check still sees weak words that the bar only partly covers', async ({ page }, { project }) => {
  test.skip(project.name === 'desktop', 'Only phones have the bar')
  await open(page)
  await page.evaluate(() => scrollTo(0, 300))
  const bar = page.locator('[class*="_bar_"]')
  await expect(bar).toBeVisible()
  // The bar covers 8px to 56px. The first words are under it, and the second stick out below it.
  await page.evaluate(() => {
    for (const [text, top] of [['fully covered', 20], ['partly covered', 44]] as const) {
      const words = document.createElement('p')
      words.textContent = text
      words.style.cssText = `position: fixed; top: ${top}px; left: 60px; margin: 0; color: #0d2233; background: #0b1f2f`
      document.querySelector('main')?.append(words)
    }
  })
  const measured = await measureText(page, 'screen')
  const ratioOf = (words: string) => measured.find(({ text }) => text === words)?.ratio
  expect(ratioOf('fully covered')).toBeUndefined()
  expect(ratioOf('partly covered')).toBeLessThan(1.5)
  expect(ratioOf('34 days, until 1 May')).toBeGreaterThan(4.5)
})

// ---- The other screens ----

test('changes made on Today and Owed show here, and saved spending survives a reload', async ({ page }) => {
  await open(page)
  await press(page, /^Careful/)
  await press(page, 'Save as my spending')
  await page.reload()
  await expect(title(page)).toHaveAccessibleName(/lasts 40 days$/)

  const go = (name: string) => page.getByRole('link', { name, exact: true }).click()
  await go('Owed')
  await page.getByRole('button', { name: /^They paid/ }).first().click()
  await go('Plan')
  // Northline's ₹18,000 is in the bank now, so there is nobody to tick.
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByRole('img', { name: /starting at ₹60,300/ })).toBeVisible()
  await expect(title(page)).not.toHaveAccessibleName(/lasts 40 days$/)

  await go('Today')
  await press(page, 'Reset demo')
  await press(page, 'Yes, reset')
  await go('Plan')
  await expect(title(page)).toHaveAccessibleName(/lasts 34 days$/)
  await expect(page.getByRole('checkbox')).toHaveCount(1)
})

test('every control is at least 44px', async ({ page }) => {
  await open(page, 'three-late')
  await press(page, /^Careful/)
  await press(page, 'Save as my spending')
  const small = await page
    .locator('main :is(button, input[type=range], label:has([type=checkbox])):visible')
    .evaluateAll((elements) =>
      elements
        .map((element) => ({ name: element.textContent, box: element.getBoundingClientRect() }))
        .filter(({ box }) => box.width < 44 || box.height < 44)
        .map(({ name }) => name),
    )
  expect(small).toEqual([])
})

/** Labels of the chart that share a line and have less than 8px between them. */
const closeLabels = (page: Page) =>
  page.locator('[class*="_axis_"] > span:visible, [class*="_dotted_"]').evaluateAll((labels) => {
    if (labels.length < 3) return [`only ${labels.length} labels found`]
    const boxes = labels.map((label) => ({ text: label.textContent, box: label.getBoundingClientRect() }))
    return boxes.flatMap((a, n) =>
      boxes
        .slice(n + 1)
        .filter(({ box: b }) => a.box.top < b.bottom && b.top < a.box.bottom)
        .filter(({ box: b }) => Math.max(a.box.left, b.left) - Math.min(a.box.right, b.right) < 8)
        .map((b) => `"${a.text}" and "${b.text}"`),
    )
  })

for (const [state, isTicked] of [
  ['long-names', false],
  ['long-names', true],
  ['three-late', true],
  ['over-94', false],
  ['new-account', false],
] as const) {
  test(`nothing overlaps at sizes between the two mockups: ${state}${isTicked ? ', ticked' : ''}`, async ({ page }, { project }) => {
    test.skip(project.name === 'phone', 'It changes the width itself')
    await open(page, state)
    if (isTicked) for (const box of await page.getByRole('checkbox').all()) await box.check()
    // Ticking scrolls down, where the bar floats over the page on purpose. Its own tests cover that.
    await page.evaluate(() => scrollTo(0, 0))
    for (const width of [320, 340, 359, 360, 390, 430, 600, 767, 768, 820, 1007, 1008, 1100, 1280, 1920]) {
      await page.setViewportSize({ width, height: 800 })
      await page.waitForTimeout(50)
      expect(await problems(page), `at ${width}`).toEqual([])
      expect(await closeLabels(page), `labels under the chart at ${width}`).toEqual([])
      if (width >= 768) continue
      // On phones the switch is never wider than the panels, which leave 16px on each side.
      const ways = await page.locator('[class*="_ways_"]').boundingBox()
      expect(ways?.x, `switch at ${width}`).toBeGreaterThanOrEqual(16)
      expect((ways?.x ?? 0) + (ways?.width ?? width), `switch at ${width}`).toBeLessThanOrEqual(width - 16)
    }
  })
}
