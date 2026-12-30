// Lint rules for `npm run lint`: the old JavaScript and the new TypeScript.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import js from '@eslint/js'
import { defineConfig, globalIgnores, includeIgnoreFile } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Folders that git ignores on this computer only. Lint skips them too.
const localIgnores = fileURLToPath(new URL('.git/info/exclude', import.meta.url))

export default defineConfig(
  // Build output and test reports.
  globalIgnores(['dist', 'playwright-report', 'test-results']),
  existsSync(localIgnores) ? includeIgnoreFile(localIgnores) : [],
  // Old files that fail these rules. They are replaced by the new app, so remove them from
  // this list (or delete them) as that happens. New code must not be added here.
  globalIgnores(['src/App.jsx', 'src/dashboard-api.js']),
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strict],
  },
  {
    // Browser code.
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    // Servers, config files and browser tests run in Node.
    files: ['server/**', 'api/**', 'e2e/**', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
)
