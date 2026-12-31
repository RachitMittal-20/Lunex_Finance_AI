// Looks at a whole screen: waits until it is still, finds words that are cut off or on top of each
// other, takes its picture and measures every word. Used by owed.spec.ts and plan.spec.ts.
import { expect, type Page } from '@playwright/test'
import { measureText } from './readable'

const folder = 'test-results/ui'

/** Fonts, pictures and movement are finished. */
export async function settle(page: Page) {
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

/** Finds words that are cut off, off the page or on top of others, and boxes that scroll. */
export const problems = (page: Page) =>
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
    const words: { node: Node; text: string; box: DOMRect }[] = []
    // Words only for screen readers are clipped away, and so are lines after the last one that fits.
    const isClipped = (element: Element | null): boolean =>
      element !== null && (getComputedStyle(element).clipPath !== 'none' || isClipped(element.parentElement))
    const walker = document.createTreeWalker(document.querySelector('main') as Element, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement
      if (!parent || !walker.currentNode.textContent?.trim() || !parent.checkVisibility()) continue
      if (parent.closest('datalist, [role=status]') || getComputedStyle(parent).visibility === 'hidden') continue
      if (isClipped(parent)) continue
      const isCut = getComputedStyle(parent).overflowY === 'hidden'
      const { right, bottom } = parent.getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(walker.currentNode)
      // A line is taller than its letters, most of all for the big number. Letters fill about the
      // middle 0.8 of the font size.
      const letters = parseFloat(getComputedStyle(parent).fontSize) * 0.8
      for (const { x, y, width, height } of range.getClientRects()) {
        if (isCut && y >= bottom) continue
        const wide = isCut ? Math.min(width, right - x) : width
        const box = new DOMRect(x, y + (height - letters) / 2, wide, letters)
        words.push({ node: walker.currentNode, text: walker.currentNode.textContent, box })
      }
    }
    words.forEach((a, n) =>
      words.slice(n + 1).forEach((b) => {
        const isOver =
          a.node !== b.node &&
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

/**
 * Saves test-results/ui/<name>.png and checks that everything on it can be read. 'page' is for
 * desktops and takes the whole page. 'screen' is for phones: it measures at every place the page
 * can scroll to, and saves a second picture, -end.png, at the end of the page.
 */
export async function takePicture(page: Page, name: string, area: 'page' | 'screen') {
  await page.mouse.move(0, 0)
  await settle(page)
  const path = `${folder}/${name}`
  expect(await problems(page)).toEqual([])

  const measured = []
  if (area === 'page') {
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
  console.log(`${name}: lowest contrast ${worst?.ratio.toFixed(2)} ("${worst?.text}")`)
  expect(worst?.ratio).toBeGreaterThanOrEqual(4.5)
}
