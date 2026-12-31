// Checks Today in a real browser: a picture of every state, that nothing overlaps or is cut off,
// the move to new numbers, and the room kept for the scrollbar.
// Pictures are saved in test-results/ui as today-<state>-<size>-<theme>.png. Phones also get
// today-<state>-<size>-<theme>-end.png, scrolled to the end of the page.
import { chromium, expect, test, type Page } from '@playwright/test'
import { testStates, type TestState } from '../src/features/today/testStates'
import { measureText } from './readable'

const folder = 'test-results/ui'
const states = Object.keys(testStates) as TestState[]

async function open(page: Page, state: TestState, theme: 'night' | 'day' = 'night') {
  await page.addInitScript(
    ([data, light]) => {
      // Only on the first load, so changes made in a test survive a reload.
      if (localStorage.getItem('lunex:demo')) return
      localStorage.setItem('lunex:demo', data)
      localStorage.setItem('lunex:light', light)
    },
    [JSON.stringify(testStates[state]), theme] as const,
  )
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /^Left to spend/ })).toBeVisible()
  await expect(page.getByText('Your saved demo was damaged')).toHaveCount(0)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
}

// Finds text that is cut off, labels that overlap, and anything wider than the page.
const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = []
    if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways')

    const overlap = (a: DOMRect, b: DOMRect) =>
      a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
    // As wide as the words and as tall as the element, which itself can be as wide as the page.
    const wordsBox = (element: Element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      const { x, width } = range.getBoundingClientRect()
      const { y, height } = element.getBoundingClientRect()
      return new DOMRect(x, y, width, height)
    }
    const compare = (name: string, elements: Element[]) => {
      const boxes = elements
        .filter((e) => e.checkVisibility())
        .map((e) => ({ e, box: e.matches('h1 *, p') ? wordsBox(e) : e.getBoundingClientRect() }))
      boxes.forEach((a, n) =>
        boxes.slice(n + 1).forEach((b) => {
          if (overlap(a.box, b.box)) found.push(`${name}: "${a.e.textContent}" is over "${b.e.textContent}"`)
        }),
      )
    }
    const all = (selector: string) => [...document.querySelectorAll(selector)]
    // The words, not only the space planned for them, which they could stick out of.
    compare('timeline', all('[data-label] [data-measure]'))
    compare('top part', [
      ...all('main h1 > span, main h1 ~ p, main h1 ~ button, [class*=moonText], [class*=working]'),
      ...all('[class*=note_], [class*=next_], [class*=chase_], section[class*=card]'),
    ])
    compare('number and moon', [...all('main h1 > span'), ...all('main svg[role=img]')])

    for (const element of all('main *')) {
      const { overflow, textOverflow, clipPath } = getComputedStyle(element)
      const box = element.getBoundingClientRect()
      if (!element.checkVisibility() || !element.textContent || clipPath !== 'none') continue
      // A long name on the line ends in dots on purpose. The chase card shows it in full.
      if (overflow !== 'visible' && textOverflow !== 'ellipsis' && element.scrollWidth > element.clientWidth + 1) {
        found.push(`cut off: "${element.textContent}"`)
      }
      if (box.right > innerWidth + 1 || box.left < -1) found.push(`off the page: "${element.textContent}"`)
    }
    return found
  })

async function picture(page: Page, name: string, size: string, theme: string) {
  await page.mouse.move(0, 0)
  const path = `${folder}/today-${name}-${size}-${theme}`
  expect(await problems(page)).toEqual([])

  const measured = []
  if (size === 'desktop') {
    await page.screenshot({ path: `${path}.png`, fullPage: true })
    measured.push(...(await measureText(page)))
  } else {
    await page.screenshot({ path: `${path}.png` })
    measured.push(...(await measureText(page, 'screen')))
    // Every place the content can be while it moves over the still picture, one screen at a time.
    const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    for (let y = 0; y < end; ) {
      y = Math.min(end, y + 400)
      await page.evaluate((to) => scrollTo(0, to), y)
      measured.push(...(await measureText(page, 'screen')))
    }
    if (end > 0) await page.screenshot({ path: `${path}-end.png` })
    await page.evaluate(() => scrollTo(0, 0))
  }
  measured.sort((a, b) => a.ratio - b.ratio)
  const [worst] = measured
  console.log(`${name} ${size} ${theme}: lowest contrast ${worst?.ratio.toFixed(2)} ("${worst?.text}")`)
  expect(worst?.ratio).toBeGreaterThanOrEqual(4.5)
}

for (const theme of ['night', 'day'] as const) {
  for (const state of states) {
    test(`${state} in ${theme} light`, async ({ page }, { project }) => {
      // Northline paying is done by pressing the button, so the picture has the message and Undo.
      if (state === 'northline-paid') {
        await open(page, 'sample', theme)
        await page.getByRole('button', { name: 'They paid' }).click()
        await expect(page.getByRole('heading', { level: 1 })).toContainText('₹36,000')
      } else await open(page, state, theme)
      await picture(page, state, project.name, theme)
    })
  }

  for (const state of ['sample', 'money-short', 'kept-for-later', 'overdue-bill'] as const) {
    test(`${state} with the maths open in ${theme} light`, async ({ page }, { project }) => {
      await open(page, state, theme)
      await page.getByRole('button', { name: 'How is this worked out?' }).click()
      await picture(page, `${state}-maths`, project.name, theme)
    })
  }
}

// The mockup, two common phones with the browser bars showing, and the smallest phone.
const phones = [
  [390, 844],
  [390, 664],
  [360, 660],
  [320, 568],
] as const

for (const [width, height] of phones) {
  test.describe(`on a ${width}x${height} phone`, () => {
    test.beforeEach(async ({ page }, { project }) => {
      test.skip(project.name === 'desktop', 'Phones only')
      await page.setViewportSize({ width, height })
    })

    for (const theme of ['night', 'day'] as const) {
      // The second one has the longest line under the number.
      for (const state of ['sample', 'money-short'] as const) {
        test(`${state} is readable in ${theme} light`, async ({ page }, { project }) => {
          await open(page, state, theme)
          await picture(page, `${state}-${width}x${height}`, project.name, theme)
        })
      }
    }

    test('the picture is at least 844px tall and lines up with its copy behind the menu', async ({ page }) => {
      await open(page, 'sample')
      const boxes = await page
        .locator('[data-scene]')
        .evaluateAll((scenes) => scenes.map((scene) => scene.getBoundingClientRect().toJSON()))
      expect(boxes).toHaveLength(2)
      expect(boxes[0]).toEqual(boxes[1])
      expect(boxes[0]).toMatchObject({ top: 0, height: Math.max(844, height) })
    })

    test('the chase buttons are fully visible without scrolling', async ({ page }) => {
      test.skip(width === 320, 'The smallest phone may need a scroll')
      await open(page, 'sample')
      const menu = await page.getByRole('navigation', { name: 'Main' }).boundingBox()
      if (!menu) throw new Error('No menu')
      for (const button of [
        page.getByRole('link', { name: 'Draft reminder' }),
        page.getByRole('button', { name: 'They paid' }),
      ]) {
        const box = await button.boundingBox()
        if (!box) throw new Error('No button')
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.y + box.height).toBeLessThanOrEqual(menu.y)
        // Nothing covers it: the button itself is on top at its first and last row of pixels.
        const isOnTop = await button.evaluate((element) => {
          const { x, width, top, bottom } = element.getBoundingClientRect()
          return [top + 1, bottom - 1].every((y) => element.contains(document.elementFromPoint(x + width / 2, y)))
        })
        expect(isOnTop).toBe(true)
      }
      expect(await page.evaluate(() => scrollY)).toBe(0)
    })
  })
}

test('nothing overlaps at sizes between the two mockups', async ({ page }, { project }) => {
  test.skip(project.name === 'phone', 'It changes the width itself')
  await open(page, 'long-client-name')
  for (const width of [320, 360, 430, 600, 767, 768, 820, 899, 900, 1024, 1099, 1100, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForTimeout(100)
    expect(await problems(page), `at ${width}`).toEqual([])
  }
})

for (const theme of ['night', 'day'] as const) {
  test(`the words stay readable on a taller picture in ${theme} light`, async ({ page }, { project }) => {
    test.skip(project.name === 'phone', 'The phone picture is always one screen tall')
    await open(page, 'sample', theme)
    for (const height of [1100, 1400]) {
      await page.setViewportSize({ width: 1360, height })
      const [worst] = await measureText(page)
      console.log(`${height} tall ${theme}: lowest contrast ${worst?.ratio.toFixed(2)} ("${worst?.text}")`)
      expect(worst?.ratio).toBeGreaterThanOrEqual(4.5)
    }
  })
}

test('the six labels are on the line on desktop and in a list on phones', async ({ page }, { project }) => {
  await open(page, 'six-close')
  await expect(page.locator('[data-timeline]')).toHaveAttribute(
    'data-timeline',
    project.name === 'phone' ? 'list' : 'line',
  )
  await expect(page.locator('[data-label]')).toHaveCount(6)
})

test('the number and moon reach the new values in under 600ms', async ({ page }) => {
  await open(page, 'sample')
  // Watches every change to the title and the moon after the press. Runs in the browser.
  const { frames, time, moons } = await page.evaluate(async () => {
    const title = document.querySelector('main h1') as HTMLElement
    const moon = document.querySelector('main svg[role=img]') as SVGElement
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === 'They paid')
    const frames: string[] = []
    const moons = new Set<string | null | undefined>()
    let time = 0
    const start = performance.now()
    const watch = new MutationObserver(() => {
      time = performance.now() - start
      frames.push(title.textContent ?? '')
      moons.add(moon.querySelector('clipPath path')?.getAttribute('d'))
    })
    for (const element of [title, moon]) {
      watch.observe(element, { subtree: true, childList: true, characterData: true, attributes: true })
    }
    button?.click()
    await new Promise((done) => setTimeout(done, 1000))
    return { frames, time, moons: moons.size }
  })
  console.log(`last change after ${Math.round(time)}ms, ${frames.length} steps`)
  expect(frames.at(-1)).toContain('₹36,000')
  expect(frames.length).toBeGreaterThan(5)
  expect(moons).toBeGreaterThan(5)
  expect(frames.join()).not.toContain('.')
  expect(time).toBeLessThan(600)
})

test('paying, undoing and resetting work after a reload', async ({ page }) => {
  await open(page, 'sample')
  const title = page.getByRole('heading', { level: 1 })
  await page.getByRole('button', { name: 'They paid' }).click()
  await expect(title).toContainText('₹36,000')
  await expect(page.getByText('About ₹3,000 a day')).toBeVisible()
  await expect(page.getByText('₹42,000 owed')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused()
  await page.reload()
  await expect(title).toContainText('₹36,000')
  await page.getByRole('button', { name: 'Reset demo' }).click()
  await page.getByRole('button', { name: 'Yes, reset' }).click()
  await expect(title).toContainText('₹18,000')
  await expect(page.getByText('₹60,000 owed')).toBeVisible()
  await page.getByRole('link', { name: 'Draft reminder' }).click()
  await expect(page).toHaveURL('/owed?invoice=inv-1')
})

test('every button and link is at least 44px, also in the messages', async ({ page }) => {
  await open(page, 'overdue-bill')
  await page.getByRole('button', { name: 'They paid' }).click()
  await page.getByRole('button', { name: 'Reset demo' }).click()
  await expect(page.getByRole('button', { name: 'Yes, it’s paid' })).toBeVisible()
  const sizes = await page.locator('a:visible, button:visible').evaluateAll((elements) =>
    elements.map((element) => {
      const { width, height } = element.getBoundingClientRect()
      return { name: element.textContent, width, height }
    }),
  )
  expect(sizes.filter(({ width, height }) => width < 44 || height < 44)).toEqual([])
})

test('the menu does not move when a screen has a scrollbar', async ({ baseURL }, { project }) => {
  test.skip(project.name === 'phone', 'Phone scrollbars take no room')
  // Playwright hides scrollbars, and on macOS they lie over the page. Start a browser with the kind
  // that takes room, as on Windows.
  const browser = await chromium.launch({
    ignoreDefaultArgs: ['--hide-scrollbars'],
    args: ['--disable-features=OverlayScrollbar'],
  })
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
  const places = []
  // Today is longer than the window. Owed is shorter than a tall one.
  for (const [path, height] of [['/', 900], ['/owed', 2000]] as const) {
    await page.setViewportSize({ width: 1360, height })
    await page.goto(`${baseURL}${path}`)
    await page.evaluate(() => document.fonts.ready)
    places.push({
      menu: (await page.locator('header nav').boundingBox())?.x,
      scrolls: await page.evaluate(() => document.documentElement.scrollHeight > innerHeight),
      room: await page.evaluate(() => innerWidth - document.documentElement.getBoundingClientRect().width),
    })
  }
  await browser.close()
  console.log('menu with scrollbars:', places)
  // One screen scrolls and the other does not, or this would prove nothing.
  expect(places.map(({ scrolls }) => scrolls)).toEqual([true, false])
  expect(places[0]?.room).toBeGreaterThan(0)
  expect(places[0]?.menu).toBe(places[1]?.menu)
})
