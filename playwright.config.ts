// Browser tests for `npm run test:e2e`. They run at the two sizes the mockups are drawn at.
// Most tests use the built app on port 4173. /dev/ui is only in the development server,
// which runs on port 5174 (tests ask for it with devUrl).
import { defineConfig, devices } from '@playwright/test'

const url = 'http://localhost:4173'
export const devUrl = 'http://localhost:5174'

export default defineConfig({
  testDir: 'e2e',
  // Playwright empties this folder on every run, so it must not hold test-results/ui.
  outputDir: 'test-results/playwright',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: url, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } } },
    {
      name: 'phone',
      // One screen pixel for each mockup pixel, so pictures can be compared directly.
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
    },
  ],
  webServer: [
    {
      command: 'npm run build && npm run preview -- --port 4173 --strictPort',
      url,
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev:web -- --port 5174 --strictPort',
      url: devUrl,
      reuseExistingServer: false,
    },
  ],
})
