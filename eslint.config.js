import js from '@eslint/js';
import importPlugin from 'eslint-plugin-import';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist', 'apps/*/android'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      import: importPlugin,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      'import/no-restricted-paths': [
        'error',
        {
          zones: [
            {
              target: './packages',
              from: ['./src', './apps'],
            },
            {
              target: './apps',
              from: ['./src'],
            },
            {
              target: './src/domain',
              from: ['./src/application', './src/infrastructure', './src/ui'],
            },
            {
              target: './src/application',
              from: ['./src/infrastructure', './src/ui'],
            },
            {
              target: './src/ui',
              from: ['./src/infrastructure'],
            },
          ],
        },
      ],
    },
  },
);
