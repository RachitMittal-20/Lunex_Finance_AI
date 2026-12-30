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
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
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

test('the keyboard reaches every control and focus is visible', async ({ page }, { project }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  const reached: (string | null)[] = []
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab')
    const focus = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement
      const { outlineStyle, outlineWidth } = getComputedStyle(element)
      return { name: element.getAttribute('aria-label') ?? element.textContent, ring: `${outlineStyle} ${outlineWidth}` }
    })
    expect(focus.ring).toBe('solid 3px')
    reached.push(focus.name)
  }
  const light = 'Switch to day light'
  expect(reached).toEqual(
    project.name === 'phone'
      ? [light, 'Today', 'Owed', 'Activity', 'Plan', 'Ask']
      : ['Today', 'Owed', 'Activity', 'Plan', 'Assistant', light],
  )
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
