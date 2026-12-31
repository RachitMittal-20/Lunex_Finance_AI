// Checks that the built app starts in a real browser and that the router serves it.
// API calls are blocked, so no server or key is needed.
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
})

// The old dashboard, until the new screens replace it.
for (const path of ['/old', '/old/other/path']) {
  test(`the old dashboard loads at ${path}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto(path)

    await expect(page.getByRole('button', { name: 'AI Advisor' })).toBeVisible()
    expect(errors).toEqual([])
  })
}

// The new screens. An address that does not exist opens Today.
for (const [path, title] of [
  ['/', 'Left to spend until 9 April ₹18,000'],
  ['/owed', 'Owed to you ₹60,000'],
  ['/activity', 'Activity'],
  // Phones have shorter words.
  ['/plan', /^If nobody pays.* lasts 34 days$/],
  ['/assistant', 'Assistant'],
  ['/some/other/path', 'Left to spend until 9 April ₹18,000'],
] as const) {
  test(`the new app shows ${title} at ${path}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto(path)

    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
    expect(errors).toEqual([])
  })
}
