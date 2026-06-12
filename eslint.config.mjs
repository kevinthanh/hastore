import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.turbo/**',
      '**/*.log',
      'wordpress-plugins/**',
      'apps/api/prisma/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['apps/admin-shell/src/**/*.{ts,tsx}', 'apps/mfe-orders/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest']],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // Hai rule này đang ở mức warn vì các vi phạm còn lại nằm trong pattern
      // data-fetching thủ công (setLoading/fetch trong effect) — sẽ được thay thế
      // khi tách API client + data hooks. Nâng lên 'error' sau khi refactor xong.
      'react-hooks/exhaustive-deps': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    files: ['apps/api/src/**/*.ts', 'apps/*/vite.config.ts'],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
);
