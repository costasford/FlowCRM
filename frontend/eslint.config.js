import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      // `process.env.NODE_ENV` is not a real browser global: Vite replaces it
      // with a string at build time (and Jest provides it in tests).
      globals: { ...globals.browser, process: 'readonly' },
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      // Capitalized names are components used only in JSX, which this rule
      // can't see; `{ [key]: removed, ...rest }` is the usual way to omit a key.
      'no-unused-vars': ['error', {
        varsIgnorePattern: '^[A-Z_]',
        argsIgnorePattern: '^[A-Z_]',
        ignoreRestSiblings: true,
      }],
      // The context files export a provider and its hook together, which
      // only costs a full reload instead of a hot update while developing.
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // Tests, mocks and the Jest setup file run in Jest (on Node), so they
    // use describe/it/expect/jest and Node globals like `global`.
    files: ['src/**/__tests__/**', 'src/**/__mocks__/**', 'src/setupTests.js'],
    languageOptions: {
      globals: { ...globals.jest, ...globals.node },
    },
  },
  {
    // Config files are Node scripts.
    files: ['*.config.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
])
