// Takes the pictures that are compared with the mockups and measures the text on them.
// They are saved in test-results/ui, for example shell-today-phone-night.png.
import { expect, test } from '@playwright/test'
import { devUrl } from '../playwright.config'
import { measureText } from './readable'

const folder = 'test-results/ui'

// On phones the menu covers part of the page, and covered text can't be read or measured.
// today.spec.ts measures the rest of Today by scrolling.
const areaOn = (size: string) => (size === 'phone' ? 'screen' : 'page')

const shellPages = [
  ['today', '/'],
  ['owed', '/owed'],
  ['activity', '/activity'],
  ['plan', '/plan'],
  ['assistant', '/assistant'],
] as const

for (const [name, path] of shellPages) {
  for (const theme of ['night', 'day'] as const) {
    test(`${name} in ${theme} light is readable`, async ({ page }, { project }) => {
      await page.goto(path)
      if (theme === 'day') await page.getByRole('button', { name: 'Switch to day light' }).click()
      await page.mouse.move(0, 0)
      await page.waitForLoadState('networkidle')
      await page.evaluate(() => document.fonts.ready)
      // Finishes the cross-fade before the picture is taken.
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)))
      await page.screenshot({ path: `${folder}/shell-${name}-${project.name}-${theme}.png` })

      const [worst] = await measureText(page, areaOn(project.name))
      console.log(`${name} ${project.name} ${theme}: lowest contrast ${worst?.ratio.toFixed(2)} ("${worst?.text}")`)
      expect(worst?.ratio).toBeGreaterThanOrEqual(4.5)
    })
  }
}

for (const theme of ['night', 'day'] as const) {
  test(`the damaged demo message in ${theme} light is readable and goes away`, async ({ page }, { project }) => {
    await page.goto('/')
    if (theme === 'day') await page.getByRole('button', { name: 'Switch to day light' }).click()
    const title = page.getByRole('heading', { level: 1 })
    const chase = page.getByRole('region', { name: /late$/ })
    await page.evaluate(() => document.fonts.ready)
    const places = async () => [await title.boundingBox(), await chase.boundingBox()]
    const before = await places()

    await page.evaluate(() => localStorage.setItem('lunex:demo', 'damaged'))
    await page.reload()
    const message = page.getByRole('status')
    await expect(message).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `${folder}/shell-damaged-${project.name}-${theme}.png` })

    // It floats: nothing under it moved. It is solid, and on phones it is just above the menu.
    expect(await places()).toEqual(before)
    await expect(message).toHaveCSS('background-color', theme === 'day' ? 'rgb(255, 255, 255)' : 'rgb(13, 34, 51)')
    await expect(message).toHaveCSS('backdrop-filter', 'none')
    const box = await message.boundingBox()
    if (!box) throw new Error('No message')
    if (project.name === 'phone') {
      const menu = await page.getByRole('navigation', { name: 'Main' }).boundingBox()
      expect((menu?.y ?? 0) - (box.y + box.height)).toBeCloseTo(8, 0)
    } else {
      expect(box.x + box.width / 2).toBeCloseTo(1360 / 2, 0)
      expect(900 - (box.y + box.height)).toBeCloseTo(24, 0)
    }

    const [worst] = await measureText(page, areaOn(project.name))
    console.log(`damaged ${project.name} ${theme}: lowest contrast ${worst?.ratio.toFixed(2)} ("${worst?.text}")`)
    expect(worst?.ratio).toBeGreaterThanOrEqual(4.5)
    const ok = await page.getByRole('button', { name: 'OK' }).boundingBox()
    expect(ok?.height).toBeGreaterThanOrEqual(44)

    await page.getByRole('button', { name: 'OK' }).click()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: /^Left to spend/ })).toBeVisible()
    await expect(page.getByRole('status')).toHaveCount(0)
  })
}

test('every component is readable in night and day', async ({ page }, { project }) => {
  await page.goto(`${devUrl}/dev/ui`)
  await expect(page.getByRole('region', { name: 'Components, day' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  for (const theme of ['night', 'day'] as const) {
    // A crop of the whole page. A picture of one tall element can come out shifted on phones.
    const clip = await page.getByRole('region', { name: `Components, ${theme}` }).boundingBox()
    if (!clip) throw new Error(`No ${theme} section`)
    await page.screenshot({ path: `${folder}/dev-ui-${project.name}-${theme}.png`, fullPage: true, clip })
  }

  const measured = await measureText(page)
  console.log(
    `dev-ui ${project.name}: lowest contrast`,
    measured.slice(0, 4).map(({ text, ratio }) => `${ratio.toFixed(2)} ("${text}")`),
  )
  expect(measured[0]?.ratio).toBeGreaterThanOrEqual(4.5)
})
