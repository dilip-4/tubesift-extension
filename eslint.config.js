// @ts-check
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

/**
 * Privacy/security guard rails (see docs/SECURITY.md):
 * TubeSift must never make network requests or inject untrusted HTML. These rules make
 * accidental violations fail CI rather than relying on review alone.
 */
const networkAndHtmlRestrictions = {
  'no-restricted-globals': [
    'error',
    { name: 'fetch', message: 'TubeSift makes no network requests.' },
    { name: 'XMLHttpRequest', message: 'TubeSift makes no network requests.' },
    { name: 'WebSocket', message: 'TubeSift makes no network requests.' },
    { name: 'EventSource', message: 'TubeSift makes no network requests.' },
  ],
  'no-restricted-properties': [
    'error',
    { property: 'innerHTML', message: 'Use textContent or React rendering; never inject HTML.' },
    { property: 'outerHTML', message: 'Use textContent or React rendering; never inject HTML.' },
    { property: 'insertAdjacentHTML', message: 'Never inject HTML.' },
    { object: 'navigator', property: 'sendBeacon', message: 'TubeSift makes no network requests.' },
    { object: 'document', property: 'write', message: 'Never inject HTML.' },
  ],
  'no-restricted-syntax': [
    'error',
    {
      selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
      message: 'Never inject HTML.',
    },
  ],
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
};

export default defineConfig(
  {
    ignores: [
      '.output/**',
      '.output-e2e/**',
      '.wxt/**',
      'coverage/**',
      'node_modules/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['eslint.config.js', 'scripts/*.mjs'] },
        tsconfigRootDir: import.meta.dirname,
      },
      globals: { ...globals.browser },
    },
    rules: {
      ...networkAndHtmlRestrictions,
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['src/**/*.tsx', 'src/hooks/**/*.ts'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Architectural boundary: the core engine is pure TypeScript and reusable outside the
    // extension. It must not depend on React, WXT, Chrome APIs or the YouTube adapter.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-dom', 'react/*'],
              message: 'core/ must not depend on React.',
            },
            { group: ['wxt', 'wxt/*', '#imports'], message: 'core/ must not depend on WXT.' },
            {
              group: ['@/youtube/*', '@/application/*', '@/ui/*', '@/storage/*', '@/entrypoints/*'],
              message: 'core/ must not depend on outer layers.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'chrome', message: 'core/ must not use browser extension APIs.' },
        { name: 'browser', message: 'core/ must not use browser extension APIs.' },
        { name: 'document', message: 'core/ must not touch the DOM.' },
        { name: 'window', message: 'core/ must not touch the DOM.' },
        { name: 'fetch', message: 'TubeSift makes no network requests.' },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.ts', 'tests/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-console': 'off' },
  },
  {
    // Plain-JS Node build scripts: no TypeScript types to check against.
    files: ['scripts/**/*.mjs', 'eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // Test fixtures legitimately build DOM from HTML strings they own.
    files: ['tests/**/*.ts', 'tests/**/*.tsx'],
    rules: { 'no-restricted-properties': 'off', 'no-restricted-globals': 'off' },
  },
);
