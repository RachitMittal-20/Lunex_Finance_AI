// Settings for the dev server, the production build and the unit tests (Vitest).
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Keep the browser's own Host header, so the same-origin check in server/index.js passes.
      '/api': { target: 'http://localhost:3001', changeOrigin: false },
    },
  },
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
