// Measures text contrast on the real background. Used by screens.spec.ts, today.spec.ts and owed.spec.ts.
// It hides the text, takes a picture, and compares each text colour with the pixels that were
// behind it. This counts the scene, the blur and the glass, which reading CSS colours cannot do.
import type { Page } from '@playwright/test'

export type TextContrast = { text: string; ratio: number }

/**
 * The contrast of every visible piece of text, lowest first. Text under the floating message about
 * damaged data is left out, because nobody can read it until the message is closed.
 * 'page' measures the whole page. 'screen' measures only what is on the screen now and not under
 * something else. Phones need it after scrolling, because their picture and menu stay still.
 */
export async function measureText(page: Page, area: 'page' | 'screen' = 'page'): Promise<TextContrast[]> {
  // Where each piece of text is, and its colour. Runs in the browser.
  const pieces = await page.evaluate((isScreen) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!canvas) throw new Error('No canvas')
    const readColour = (colour: string, opacity: number) => {
      canvas.clearRect(0, 0, 1, 1)
      canvas.fillStyle = colour
      canvas.fillRect(0, 0, 1, 1)
      const [r = 0, g = 0, b = 0, a = 0] = canvas.getImageData(0, 0, 1, 1).data
      return [r, g, b, (a / 255) * opacity]
    }
    const opacityOf = (element: Element | null): number =>
      element ? Number(getComputedStyle(element).opacity) * opacityOf(element.parentElement) : 1

    const message = document.querySelector('[role=status]')
    const cover = message?.getBoundingClientRect()
    const isCovered = (element: Element, { left, right, top, bottom }: DOMRect) =>
      cover !== undefined &&
      !message?.contains(element) &&
      left < cover.right &&
      right > cover.left &&
      top < cover.bottom &&
      bottom > cover.top

    const found: { text: string; colour: number[]; box: number[] }[] = []
    const add = (text: string, element: Element, colour: string, rect: DOMRect) => {
      if (rect.width < 1 || rect.height < 1 || !element.checkVisibility()) return
      if (isCovered(element, rect)) return
      // Words that are only for screen readers are clipped away.
      if (element.closest('[class*=date], [class*=unseen]') && getComputedStyle(element).clipPath !== 'none') return
      if (isScreen) {
        const isOnTop = (y: number) => {
          const top = document.elementFromPoint(rect.x + rect.width / 2, y)
          return top !== null && (element.contains(top) || top.contains(element))
        }
        // Text that is even partly off the screen has no pixels behind it there.
        if (rect.top < 0 || rect.bottom > innerHeight) return
        if (!isOnTop(rect.top + 1) || !isOnTop(rect.bottom - 1)) return
      }
      found.push({
        text,
        colour: readColour(colour, opacityOf(element)),
        box: [rect.x + (isScreen ? 0 : scrollX), rect.y + (isScreen ? 0 : scrollY), rect.width, rect.height],
      })
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const element = node.parentElement
      if (!element || !node.textContent?.trim()) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const rect of range.getClientRects()) {
        add(node.textContent.trim(), element, getComputedStyle(element).color, rect)
      }
    }
    for (const input of document.querySelectorAll('input:not([type=range]), textarea')) {
      const { value, placeholder } = input as HTMLInputElement | HTMLTextAreaElement
      const colour = getComputedStyle(input, value ? undefined : '::placeholder').color
      // The part inside the border and rounded corners, where the words are.
      const { x, y, width, height } = input.getBoundingClientRect()
      add(value || placeholder, input, colour, new DOMRect(x + 16, y + 8, width - 32, height - 16))
    }
    return found
  }, area === 'screen')

  // The calendar button is inside the date box, but it is not text.
  const hidden = await page.addStyleTag({
    content: `::-webkit-calendar-picker-indicator { opacity: 0 !important; }
      *, *::placeholder { color: transparent !important; text-decoration-color: transparent !important; }`,
  })
  const picture = await page.screenshot({ fullPage: area === 'page', scale: 'css', animations: 'disabled' })
  await hidden.evaluate((style) => (style as Element).remove())

  return page.evaluate(
    async ({ pieces, picture }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${picture}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) throw new Error('No canvas')
      context.drawImage(image, 0, 0)

      // WCAG relative luminance.
      const light = (rgb: number[]) => {
        const [r = 0, g = 0, b = 0] = rgb.map((channel) => {
          const c = channel / 255
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }

      return pieces
        .map(({ text, colour, box }) => {
          const [x = 0, y = 0, width = 0, height = 0] = box.map(Math.round)
          const pixels = context.getImageData(x, y, Math.max(1, width), Math.max(1, height)).data
          const [r = 0, g = 0, b = 0, alpha = 1] = colour
          const ratios: number[] = []
          for (let i = 0; i < pixels.length; i += 4) {
            const behind = [pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0]
            const front = [r, g, b].map((channel, n) => channel * alpha + (behind[n] ?? 0) * (1 - alpha))
            const [low = 0, high = 0] = [light(front), light(behind)].sort((p, q) => p - q)
            ratios.push((high + 0.05) / (low + 0.05))
          }
          // The worst 1% is left out: it is single star pixels, not what a letter sits on.
          ratios.sort((p, q) => p - q)
          return { text, ratio: ratios[Math.floor(ratios.length * 0.01)] ?? 0 }
        })
        .sort((p, q) => p.ratio - q.ratio)
    },
    { pieces, picture: picture.toString('base64') },
  )
}
