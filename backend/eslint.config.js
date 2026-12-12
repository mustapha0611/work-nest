import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// The type-aware rules only make sense for files in the TypeScript project.
// Scoping them to `.ts` keeps the plain-JavaScript load script on the default
// parser instead of asking the project service for a program it does not have.
const typedConfigs = tseslint.configs.recommendedTypeChecked.map((config) => ({
  ...config,
  files: ['**/*.ts'],
}));

export default tseslint.config(
  {
    // Config files are plain JavaScript and are not part of the TypeScript project.
    ignores: ['dist/**', 'src/generated/**', 'eslint.config.js'],
  },
  js.configs.recommended,
  ...typedConfigs,
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
      },
    },
  },
  {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
