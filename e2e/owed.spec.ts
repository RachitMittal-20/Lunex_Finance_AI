// Checks Owed in a real browser: a picture of every state, that everything can be read and nothing
// is cut off, that messages never move the page, and the whole path from "They paid" to WhatsApp.
// Pictures are saved in test-results/ui as owed-<state>-<size>-<theme>.png. Phones also get
// -end.png, scrolled to the end of the page. WhatsApp is never really opened.
import { expect, test, type Page } from '@playwright/test'
import { type OwedState, owedStates } from '../src/features/owed/testStates'
import { measureText } from './readable'

const folder = 'test-results/ui'
const themes = ['night', 'day'] as const
type Theme = (typeof themes)[number]

async function open(page: Page, state: OwedState, theme: Theme = 'night', address = '/owed') {
  await page.addInitScript(
    ([data, light]) => {
      // Only on the first load, so changes made in a test survive a reload.
      if (localStorage.getItem('lunex:demo')) return
      localStorage.setItem('lunex:demo', data)
      localStorage.setItem('lunex:light', light)
    },
    [JSON.stringify(owedStates[state]), theme] as const,
  )
  await page.goto(address)
  await expect(page.getByRole('heading', { level: 1, name: /^Owed to you/ })).toBeVisible()
  await expect(page.getByText('Your saved demo was damaged')).toHaveCount(0)
  await settle(page)
}

// Fonts, pictures and movement are finished.
async function settle(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        let last = -1
        let still = 0
        const look = () => {
          still = scrollY === last ? still + 1 : 0
          last = scrollY
          if (still > 10) done()
          else requestAnimationFrame(look)
        }
        look()
      }),
  )
}

const list = (page: Page) => page.getByRole('region', { name: 'Who owes you' })
const rows = (page: Page) => list(page).locator('button[aria-pressed]')
const card = (page: Page) => page.getByRole('region', { name: /^Remind |paid$/ })
const box = (page: Page) => page.getByLabel('Suggested message. Change anything.')
const theyPaid = (page: Page) => page.getByRole('button', { name: /^They paid/ }).first()

/** Finds words that are cut off, off the page or on top of others, and boxes that scroll. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = []
    if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways')

    for (const element of document.querySelectorAll('main *')) {
      const { overflowX, overflowY, clipPath } = getComputedStyle(element)
      if (!element.checkVisibility() || clipPath !== 'none' || element.matches('[class*=glow]')) continue
      const what = `${element.tagName} "${(element as HTMLTextAreaElement).value ?? element.textContent}"`
      const box = element.getBoundingClientRect()
      if (box.right > innerWidth + 1 || box.left < -1) found.push(`off the page: ${what}`)
      if (/auto|scroll/.test(overflowX + overflowY)) found.push(`can scroll: ${what}`)
      if (element.matches('textarea') && element.scrollHeight > element.clientHeight) found.push(`cut off: ${what}`)
    }

    // The words themselves, because a box can be wider than what is in it.
    const words: { text: string; box: DOMRect }[] = []
    const walker = document.createTreeWalker(document.querySelector('main') as Element, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement
      if (!parent || !walker.currentNode.textContent?.trim() || !parent.checkVisibility()) continue
      if (parent.closest('datalist, [role=status]') || getComputedStyle(parent).visibility === 'hidden') continue
      const range = document.createRange()
      range.selectNodeContents(walker.currentNode)
      // A line is taller than its letters, most of all for the big number. Letters fill about the
      // middle 0.8 of the font size.
      const letters = parseFloat(getComputedStyle(parent).fontSize) * 0.8
      for (const { x, y, width, height } of range.getClientRects()) {
        const box = new DOMRect(x, y + (height - letters) / 2, width, letters)
        words.push({ text: walker.currentNode.textContent, box })
      }
    }
    words.forEach((a, n) =>
      words.slice(n + 1).forEach((b) => {
        const isOver =
          a.box.left < b.box.right - 1 &&
          b.box.left < a.box.right - 1 &&
          a.box.top < b.box.bottom - 1 &&
          b.box.top < a.box.bottom - 1
        if (isOver) found.push(`"${a.text}" is over "${b.text}"`)
      }),
    )
    const moon = document.querySelector('main svg[role=img]')?.parentElement?.getBoundingClientRect()
    for (const { text, box: b } of words) {
      if (moon && b.left < moon.right && moon.left < b.right && b.top < moon.bottom && moon.top < b.bottom) {
        found.push(`"${text}" is over the moon`)
      }
    }
    return found
  })

/** Takes the picture and measures every word, on phones at every place the page can scroll to. */
async function picture(page: Page, name: string, size: string, theme: Theme) {
  await page.mouse.move(0, 0)
  await settle(page)
  const path = `${folder}/owed-${name}-${size}-${theme}`
  expect(await problems(page)).toEqual([])

  const measured = []
  if (size === 'desktop') {
    await page.screenshot({ path: `${path}.png`, fullPage: true })
    measured.push(...(await measureText(page)))
  } else {
    await page.screenshot({ path: `${path}.png` })
    const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    for (let y = 0; ; y = Math.min(end, y + 300)) {
      await page.evaluate((to) => scrollTo(0, to), y)
      measured.push(...(await measureText(page, 'screen')))
      if (y >= end) break
    }
    if (end > 0) await page.screenshot({ path: `${path}-end.png` })
  }
  measured.sort((a, b) => a.ratio - b.ratio)
  const [worst] = measured
  console.log(`owed ${name} ${size} ${theme}: lowest contrast ${worst?.ratio.toFixed(2)} ("${worst?.text}")`)
  expect(worst?.ratio).toBeGreaterThanOrEqual(4.5)
}

const showErrors = async (page: Page) => {
  await page.getByLabel('Client').fill('Acme')
  await page.getByLabel('How many days late do they usually pay?').fill('-2')
  await page.getByLabel('Due date').fill('')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Enter an amount above zero.')).toBeVisible()
}

for (const theme of themes) {
  test.describe(`in ${theme} light`, () => {
    for (const state of Object.keys(owedStates) as OwedState[]) {
      test(state, async ({ page }, { project }) => {
        await open(page, state, theme)
        await picture(page, state, project.name, theme)
      })
    }

    test('too early to chase', async ({ page }, { project }) => {
      await open(page, 'sample', theme, '/owed?invoice=inv-2')
      await expect(card(page)).toContainText('They usually pay around 9 April. A reminder now is probably early.')
      await picture(page, 'too-early', project.name, theme)
    })

    test('form errors', async ({ page }, { project }) => {
      await open(page, 'sample', theme)
      await showErrors(page)
      await picture(page, 'form-errors', project.name, theme)
    })

    test('someone just paid', async ({ page }, { project }) => {
      await open(page, 'sample', theme)
      await theyPaid(page).click()
      await expect(page.getByRole('heading', { level: 1 })).toContainText('₹42,000')
      await picture(page, 'just-paid', project.name, theme)
    })

    test('switching tone', async ({ page }, { project }) => {
      await open(page, 'sample', theme)
      await box(page).fill('My own words')
      await page.getByRole('button', { name: 'Firm' }).click()
      await expect(page.getByRole('button', { name: 'Keep mine' })).toBeVisible()
      await picture(page, 'switch-tone', project.name, theme)
    })
  })
}

for (const [width, height] of [
  [390, 844],
  [390, 664],
  [360, 660],
  [320, 568],
] as const) {
  test.describe(`on a ${width}x${height} phone`, () => {
    test.beforeEach(async ({ page }, { project }) => {
      test.skip(project.name === 'desktop', 'Phones only')
      await page.setViewportSize({ width, height })
    })

    // The smallest phone may need a scroll for a very long name.
    const states = width === 320 ? (['sample', '12-invoices'] as const) : (['sample', '12-invoices', 'long-name'] as const)
    for (const theme of themes) {
      for (const state of states) {
        test(`${state}: the first client and status show without scrolling, in ${theme} light`, async ({ page }) => {
          await open(page, state, theme)
          expect(await page.evaluate(() => scrollY)).toBe(0)
          const menu = await page.getByRole('navigation', { name: 'Main' }).boundingBox()
          const first = rows(page).first()
          await expect(first).toContainText('Northline')
          await expect(first).toContainText('Chase now')
          const row = await first.boundingBox()
          if (!row || !menu) throw new Error('No row or menu')
          expect(row.y).toBeGreaterThanOrEqual(0)
          expect(row.y + row.height).toBeLessThanOrEqual(menu.y)
          const isOnTop = await first.evaluate((element) => {
            const { x, width: wide, top, bottom } = element.getBoundingClientRect()
            return [top + 1, bottom - 1].every((y) => element.contains(document.elementFromPoint(x + wide / 2, y)))
          })
          expect(isOnTop).toBe(true)
          await picture(page, `${state}-${width}x${height}`, 'phone', theme)
        })
      }
    }

    test('choosing an invoice brings its whole reminder above the menu', async ({ page }) => {
      await open(page, '12-invoices')
      await rows(page).nth(1).click()
      await settle(page)
      const menu = await page.getByRole('navigation', { name: 'Main' }).boundingBox()
      const title = await card(page).getByRole('heading').boundingBox()
      const link = await page.getByRole('link', { name: 'Open in WhatsApp' }).boundingBox()
      if (!menu || !title || !link) throw new Error('Something is missing')
      expect(title.y).toBeGreaterThanOrEqual(0)
      // The smallest phone is shorter than the card, so there only the start has to show.
      if (width > 320) expect(link.y + link.height).toBeLessThanOrEqual(menu.y)
    })
  })
}

test('"Draft reminder" on Today opens that reminder on the screen', async ({ page }) => {
  await open(page, 'sample', 'night', '/owed')
  await page.goto('/')
  await page.getByRole('link', { name: 'Draft reminder' }).click()
  await expect(page).toHaveURL('/owed?invoice=inv-1')
  await expect(card(page).getByRole('heading')).toHaveText('Remind Northline Labs')
  await settle(page)
  await expect(page.getByRole('link', { name: 'Open in WhatsApp' })).toBeInViewport({ ratio: 1 })
})

test('a screen opens at its top, even when the last one was scrolled down', async ({ page }) => {
  await open(page, '12-invoices')
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  // Pressed from the keyboard, because the desktop menu is scrolled away.
  await page.getByRole('link', { name: 'Today' }).evaluate((link) => (link as HTMLElement).click())
  await expect(page.getByRole('heading', { level: 1, name: /^Left to spend/ })).toBeVisible()
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('Northline paying here changes Today to ₹36,000, and Undo in the Paid list changes it back', async ({ page }) => {
  await open(page, 'sample')
  await theyPaid(page).click()
  const message = page.getByRole('status')
  await expect(message).toContainText('Northline Labs paid. You have ₹36,000 to spend.')
  await expect(message.getByRole('button', { name: 'Undo' })).toBeFocused()
  await expect(rows(page)).toHaveCount(3)
  await page.getByRole('link', { name: 'Today' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Left to spend until 9 April ₹36,000')
  await expect(page.getByText('₹42,000 owed')).toBeVisible()

  await page.getByRole('link', { name: 'Owed', exact: true }).click()
  await page.getByRole('button', { name: 'Undo: Northline Labs paid ₹18,000' }).click()
  await expect(rows(page)).toHaveCount(4)
  await page.getByRole('link', { name: 'Today' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Left to spend until 9 April ₹18,000')
})

test('a double click marks only one client as paid', async ({ page }) => {
  await open(page, 'sample')
  await theyPaid(page).dblclick()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('₹42,000')
  await expect(rows(page)).toHaveCount(3)
})

test('the reminder never shows another client on the way after "They paid"', async ({ page }) => {
  await open(page, 'sample')
  // Reads the card's title at every change after the press. Runs in the browser.
  const titles = await page.evaluate(async () => {
    const title = () => document.querySelector('[class*=card] h2')?.textContent ?? ''
    const seen = new Set<string>()
    const watch = new MutationObserver(() => seen.add(title()))
    watch.observe(document.querySelector('main') as Element, { subtree: true, childList: true, characterData: true })
    const buttons = [...document.querySelectorAll('button')].filter((b) => b.checkVisibility())
    buttons.find((b) => b.textContent === 'They paid')?.click()
    await new Promise((done) => setTimeout(done, 800))
    return [...seen]
  })
  expect(titles).toEqual(['Northline Labs has paid'])
})

test('messages and errors never move the page or its background', async ({ page }) => {
  await open(page, 'sample')
  const places = () =>
    page.evaluate(() => {
      const spots = [...document.querySelectorAll('[data-scene], main h1, main section, main form :is(div, input, button), main textarea')]
      // The second picture is only for phones, so it has no size on desktop.
      const boxes = spots.filter((e) => e.checkVisibility()).map((e) => {
        const { x, y, width, height } = e.getBoundingClientRect()
        // The phone's picture stays still while the page scrolls. Everything else moves with it.
        const isStill = e.matches('[data-scene]') && getComputedStyle(e.parentElement as Element).position === 'fixed'
        return [e.tagName, x, Math.round(y + (isStill ? 0 : scrollY)), width, height].join(' ')
      })
      return [document.documentElement.scrollHeight, ...boxes]
    })

  await box(page).fill('My own words')
  const before = await places()
  await page.getByRole('button', { name: 'Firm' }).click()
  await expect(page.getByText('Switch to firm?')).toBeVisible()
  expect(await places()).toEqual(before)
  await page.getByRole('button', { name: 'Keep mine' }).click()
  expect(await places()).toEqual(before)

  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Enter a client name.')).toBeVisible()
  await expect(page.getByLabel('Client')).toBeFocused()
  expect(await places()).toEqual(before)
})

test('switching tone keeps changed words until the user agrees', async ({ page }) => {
  await open(page, 'sample')
  await box(page).fill('My own words')
  await page.getByRole('button', { name: 'Firm' }).click()
  await page.getByRole('button', { name: 'Keep mine' }).click()
  await expect(box(page)).toHaveValue('My own words')
  await page.getByRole('button', { name: 'Firm' }).click()
  await page.getByRole('button', { name: 'Switch', exact: true }).click()
  await expect(box(page)).toHaveValue(/is now 13 days late/)
})

test('names with HTML, & and # are plain text, also in the WhatsApp link', async ({ page, context }) => {
  const dialogs: string[] = []
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message())
    void dialog.dismiss()
  })
  // Stands in for WhatsApp, so nothing leaves this computer.
  await context.route('https://wa.me/**', (route) => route.fulfill({ body: 'WhatsApp' }))
  await open(page, 'sample')

  for (const name of ['<img src=x onerror=alert(1)>', 'Tom & Jerry #1']) {
    await page.getByLabel('Client').fill(name)
    await page.getByLabel('Amount, ₹').fill('2,000')
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page.getByRole('status')).toContainText(`${name} added.`)
    await rows(page).filter({ hasText: name }).click()
    await expect(card(page).getByRole('heading')).toHaveText(`Remind ${name}`)

    const text = `Hi ${name}, 100% sure?\nThe invoice for ₹2,000 is due.`
    await box(page).fill(text)
    const [tab] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('link', { name: 'Open in WhatsApp' }).click(),
    ])
    await tab.waitForLoadState()
    const url = new URL(tab.url())
    expect(url.origin + url.pathname).toBe('https://wa.me/')
    expect([...url.searchParams]).toEqual([['text', text]])
    expect(url.hash).toBe('')
    expect(await tab.evaluate(() => window.opener)).toBeNull()
    await tab.close()
    // Lunex itself stays where it was, with the words still in the box.
    await expect(box(page)).toHaveValue(text)
  }

  await page.reload()
  await expect(rows(page).filter({ hasText: '<img src=x onerror=alert(1)>' })).toHaveCount(1)
  await expect(page.locator('main img')).toHaveCount(0)
  expect(dialogs).toEqual([])
})

test('adding a client works where crypto.randomUUID is missing, as over Wi-Fi without https', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Crypto.prototype, 'randomUUID', { value: undefined }))
  await open(page, 'nobody-owes-you')
  expect(await page.evaluate(() => typeof crypto.randomUUID)).toBe('undefined')
  await page.getByLabel('Client').fill('Acme')
  await page.getByLabel('How many days late do they usually pay?').fill('7')
  await page.getByLabel('Amount, ₹').fill('2000')
  await page.getByLabel('Due date').fill('2026-04-10')
  await expect(page.getByText('Due 10 April, expected around 17 April.')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('Acme added. Expect it around 17 April.')
  await expect(rows(page)).toHaveCount(1)
  await expect(page.getByLabel('Client')).toHaveValue('')
})

test('every control is at least 44px', async ({ page }) => {
  await open(page, 'sample')
  await theyPaid(page).click()
  await page.getByRole('status').waitFor()
  // Filling moves the keyboard, which would end the message, so it is measured first.
  const measure = () =>
    page.locator('a:visible, button:visible, input:visible, textarea:visible').evaluateAll((elements) =>
      elements
        .map((element) => {
          const { width, height } = element.getBoundingClientRect()
          return { name: element.textContent || element.id, width, height }
        })
        .filter(({ width, height }) => width < 44 || height < 44),
    )
  expect(await measure()).toEqual([])
  await showErrors(page)
  expect(await measure()).toEqual([])
})

test('a long message makes the box taller instead of scrolling inside it', async ({ page }) => {
  await open(page, 'sample')
  await box(page).fill('One more line of words that wraps on a phone.\n'.repeat(20) + 'x'.repeat(300))
  expect(await problems(page)).toEqual([])
})

test('nothing overlaps at sizes between the two mockups', async ({ page }, { project }) => {
  test.skip(project.name === 'phone', 'It changes the width itself')
  await open(page, 'long-name')
  await showErrors(page)
  for (const width of [320, 360, 430, 600, 767, 768, 820, 900, 1024, 1100, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForTimeout(50)
    expect(await problems(page), `at ${width}`).toEqual([])
  }
})
