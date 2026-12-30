import js from '@eslint/js'
import ts from 'typescript-eslint'
export default [
  { ignores: ['dist/**', '.local/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { files: ['scripts/browser/{shell,recovery,journey,upgrade,catalog,rebrand}.mjs'], languageOptions: { globals: {
    document: 'readonly', window: 'readonly', localStorage: 'readonly', innerWidth: 'readonly',
  } } },
  { files: ['public/*.js'], languageOptions: { globals: {
    document: 'readonly', window: 'readonly', setTimeout: 'readonly',
  } } },
]
