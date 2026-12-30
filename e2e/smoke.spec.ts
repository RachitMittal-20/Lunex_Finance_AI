// Checks that the built app starts in a real browser and that the router serves it.
// API calls are blocked, so no server or key is needed.
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
})

for (const path of ['/', '/some/other/path']) {
  test(`the app loads at ${path}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto(path)

    await expect(page.getByRole('button', { name: 'AI Advisor' })).toBeVisible()
    expect(errors).toEqual([])
  })
}
