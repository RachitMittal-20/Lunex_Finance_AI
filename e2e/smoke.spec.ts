// Checks that the built app starts in a real browser and that the router serves it.
// The demo needs no server and no key.
import { expect, test } from '@playwright/test'

// The screens. An address that does not exist opens Today, also the one the old dashboard had.
for (const [path, title] of [
  ['/', 'Left to spend until 9 April ₹18,000'],
  ['/owed', 'Owed to you ₹60,000'],
  ['/activity', 'Spent in March ₹24,098'],
  // Phones have shorter words.
  ['/plan', /^If nobody pays.* lasts 34 days$/],
  // The assistant is hidden until it is built.
  ['/assistant', 'Left to spend until 9 April ₹18,000'],
  ['/some/other/path', 'Left to spend until 9 April ₹18,000'],
  ['/old', 'Left to spend until 9 April ₹18,000'],
] as const) {
  test(`the new app shows ${title} at ${path}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto(path)

    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
    expect(errors).toEqual([])
  })
}
