// Settings for the dev server, the production build and the unit tests (Vitest).
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    // Unit tests live next to the code. Browser tests in e2e/ belong to Playwright.
    include: ['src/**/*.test.{js,jsx,ts,tsx}'],
    setupFiles: ['src/testSetup.ts'],
    // `npm test` turns coverage on. It fails if any line of the money engine is not tested.
    coverage: {
      provider: 'v8',
      include: ['src/lib/money/**/*.ts'],
      exclude: ['**/*.test.ts'],
      reporter: ['text'],
      thresholds: { lines: 100 },
    },
  },
})
