// Checks the promises the shell and components make: the old stylesheet stays on /old, nothing
// loads from another site, /dev/ui is not in the build, and the comfort settings are respected.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { devUrl } from '../playwright.config'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
})

// All CSS the page is using right now.
const cssInUse = (page: Page) =>
  page.evaluate(() =>
    [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join('\n'),
  )

test('the old stylesheet is loaded on /old and never on a new screen', async ({ page }) => {
  const files: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'stylesheet') files.push(new URL(request.url()).pathname)
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /^Left to spend/ })).toBeVisible()
  await page.waitForLoadState('networkidle')
  const newFiles = [...files]
  console.log('stylesheets on /:', newFiles)
  expect(await cssInUse(page)).not.toContain('Nunito')
  for (const file of newFiles) {
    expect(await (await page.request.get(file)).text()).not.toContain('Nunito')
  }

  // The same check must find it on /old, or it proves nothing.
  files.length = 0
  await page.goto('/old')
  await expect(page.getByRole('button', { name: 'AI Advisor' })).toBeVisible()
  console.log('stylesheets on /old:', files)
  expect(await cssInUse(page)).toContain('Nunito')
  expect(files.some((file) => !newFiles.includes(file))).toBe(true)
})

test('nothing loads from another site', async ({ page, baseURL }) => {
  const outside: string[] = []
  page.on('request', (request) => {
    const { origin, protocol } = new URL(request.url())
    if (protocol.startsWith('http') && origin !== baseURL) outside.push(request.url())
  })
  for (const path of ['/', '/assistant', '/old']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
  }
  expect(outside).toEqual([])
})

test('every ₹ is drawn with the one Figtree file in the build', async ({ page }) => {
  const built = readdirSync('dist', { recursive: true, encoding: 'utf8' })
  expect(built.filter((file) => /figtree/i.test(file))).toEqual([
    expect.stringMatching(/figtree-latin-ext-wght-normal.*\.woff2$/),
  ])

  await page.goto(`${devUrl}/dev/ui`)
  await expect(page.getByRole('region', { name: 'Components, day' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  // Ask Chrome which fonts it really used for elements whose own text has a ₹ in it.
  await page.evaluate(() => {
    for (const element of document.querySelectorAll('.lunex *')) {
      const own = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE)
      if (own.some((node) => node.textContent?.includes('₹'))) element.setAttribute('data-rupee', '')
    }
  })
  const chrome = await page.context().newCDPSession(page)
  await chrome.send('DOM.enable')
  await chrome.send('CSS.enable')
  const { root } = await chrome.send('DOM.getDocument', { depth: -1 })
  const { nodeIds } = await chrome.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-rupee]' })
  expect(nodeIds.length).toBeGreaterThan(10)
  for (const nodeId of nodeIds) {
    const { fonts } = await chrome.send('CSS.getPlatformFontsForNode', { nodeId })
    const families = fonts.map((font) => font.familyName)
    // Only Hanken Grotesk and Figtree: no system font stepped in.
    expect(families.join()).toContain('Figtree')
    expect(families.filter((family) => !/Figtree|Hanken/.test(family))).toEqual([])
  }
})

test('the top of ₹ is level with the top of the digits', async ({ page }) => {
  await page.goto(`${devUrl}/dev/ui`)
  await expect(page.getByRole('region', { name: 'Components, day' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  // For each headline amount: how far the top of the ₹ is from the top of a digit, in pixels.
  const gaps = await page.locator('[class*=symbol]').evaluateAll((symbols) => {
    const context = document.createElement('canvas').getContext('2d')
    if (!context) throw new Error('No canvas')
    const height = (element: Element, character: string) => {
      const { fontWeight, fontSize, fontFamily } = getComputedStyle(element)
      context.font = `${fontWeight} ${fontSize} ${fontFamily}`
      return context.measureText(character).actualBoundingBoxAscent
    }
    return symbols.map((symbol) => {
      const raise = parseFloat(getComputedStyle(symbol).verticalAlign)
      return raise + height(symbol, '₹') - height(symbol.parentElement as Element, '1')
    })
  })
  console.log('₹ top minus digit top:', gaps.map((gap) => gap.toFixed(1)).join(' '))
  expect(gaps.length).toBeGreaterThan(4)
  for (const gap of gaps) expect(Math.abs(gap)).toBeLessThanOrEqual(1)
})

test('/dev/ui is not in the production build', async ({ page }) => {
  const built = readdirSync('dist', { recursive: true, encoding: 'utf8' })
  const text = built
    .filter((file) => /\.(html|js|css|map)$/.test(file))
    .map((file) => readFileSync(join('dist', file), 'utf8'))
    .join('\n')
  // Words that are only in src/dev/UiPage.tsx, plus the address itself.
  for (const clue of ['dev/ui', 'UiPage', 'Components, ', 'Glass, button, text field and slider']) {
    expect(text).not.toContain(clue)
  }
  expect(built.filter((file) => file.includes('UiPage'))).toEqual([])

  // The address behaves like any other that does not exist.
  await page.goto('/dev/ui')
  await expect(page).toHaveURL('/')
})

for (const [name, url] of [
  ['the shell', '/'],
  ['/dev/ui', `${devUrl}/dev/ui`],
] as const) {
  test(`${name} has 44px touch targets and no sideways scroll`, async ({ page }) => {
    await page.goto(url)
    await expect(page.getByRole('button').first()).toBeVisible()
    const targets = await page.locator('a:visible, button:visible, input:visible').evaluateAll((elements) =>
      elements.map((element) => {
        const { width, height } = element.getBoundingClientRect()
        return { name: element.textContent || element.getAttribute('type'), width, height }
      }),
    )
    expect(targets.length).toBeGreaterThan(4)
    expect(targets.filter(({ width, height }) => height < 44 || width < 44)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}

test('the desktop menu stays in the centre of the page', async ({ page }, { project }) => {
  test.skip(project.name === 'phone', 'Phones have the bottom bar instead')
  // Each page load starts in night light again.
  await page.addInitScript(() => localStorage.clear())
  // The mockup width, and the narrowest width that still gets the top menu.
  for (const width of [1360, 768]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const menu = page.locator('header nav')
    const places: { where: string; x: number; width: number }[] = []
    for (const theme of ['night', 'day']) {
      if (theme === 'day') await page.getByRole('button', { name: 'Switch to day light' }).click()
      // Tabs are clicked, because loading a page would go back to night.
      for (const name of ['Today', 'Owed', 'Activity', 'Plan', 'Assistant']) {
        await menu.getByRole('link', { name, exact: true }).click()
        // Built screens have a sentence as their title. The others still have only their name.
        const title = { Today: /^Left to spend/, Owed: /^Owed to you/, Plan: /^If nobody pays/ }[name] ?? new RegExp(`^${name}$`)
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        const box = await menu.boundingBox()
        if (!box) throw new Error('No menu')
        places.push({ where: `${name}, ${theme}`, x: box.x, width: box.width })
      }
    }
    const pageWidth = await page.evaluate(() => document.documentElement.clientWidth)
    console.log(`menu at ${width}:`, [...new Set(places.map((p) => `x ${p.x.toFixed(2)} wide ${p.width.toFixed(2)}`))])
    for (const { where, x, width: wide } of places) {
      expect(Math.abs(x + wide / 2 - pageWidth / 2), `${where} is off centre`).toBeLessThanOrEqual(0.5)
      expect(x, `${where} moved`).toBe(places[0]?.x)
    }
  }
})

test('the keyboard reaches every control and focus is visible', async ({ page }, { project }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /^Left to spend/ })).toBeVisible()
  const light = 'Switch to day light'
  const content = ['How is this worked out?', 'Draft reminder', 'They paid']
  const expected =
    project.name === 'phone'
      ? [light, ...content, 'Reset demo', 'Today', 'Owed', 'Activity', 'Plan', 'Ask']
      : ['Today', 'Owed', 'Activity', 'Plan', 'Assistant', light, ...content, 'See everyone who owes you', 'Reset demo']
  const reached: (string | null)[] = []
  while (reached.length < expected.length) {
    await page.keyboard.press('Tab')
    const focus = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement
      const { outlineStyle, outlineWidth } = getComputedStyle(element)
      return { name: element.getAttribute('aria-label') ?? element.textContent, ring: `${outlineStyle} ${outlineWidth}` }
    })
    expect(focus.ring).toBe('solid 3px')
    reached.push(focus.name)
  }
  expect(reached).toEqual(expected)
})

test('the light choice survives a reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Switch to day light' }).click()
  await page.reload()
  await expect(page.locator('.lunex')).toHaveAttribute('data-theme', 'day')
})

test('the light switch cross-fades the scene, and does not move with reduced motion', async ({ page }) => {
  // The night picture is the second of the two.
  const night = page.locator('[data-scene] img').nth(1)
  const fade = () => night.evaluate((image) => getComputedStyle(image).transitionDuration)

  await page.goto('/')
  await expect(night).toHaveCSS('opacity', '1')
  expect(await fade()).toBe('0.6s')
  await page.getByRole('button', { name: 'Switch to day light' }).click()
  await expect(night).toHaveCSS('opacity', '0')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'Switch to night light' }).click()
  // No waiting here: the change must be instant.
  expect(await night.evaluate((image) => getComputedStyle(image).opacity)).toBe('1')
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

for (const [feature, value] of [
  ['prefers-reduced-transparency', 'reduce'],
  ['prefers-contrast', 'more'],
] as const) {
  test(`glass is solid with ${feature}`, async ({ page }) => {
    const glass = page.getByRole('button', { name: 'Switch to day light' })
    await page.goto('/')
    await expect(glass).toHaveCSS('backdrop-filter', /blur/)
    // Playwright has no option for reduced transparency, so ask Chrome directly.
    const chrome = await page.context().newCDPSession(page)
    await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: feature, value }] })
    await expect(glass).toHaveCSS('backdrop-filter', 'none')
    await expect(glass).toHaveCSS('background-color', 'rgb(13, 34, 51)')
  })
}
