module.exports = {
  root: true,
  env: {
    browser: true,
    es2022: true,
    node: true,
  },
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: {
      jsx: true,
    },
  },
  plugins: ['@typescript-eslint'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  ignorePatterns: [
    'out/**',
    'dist/**',
    'build/**',
    'node_modules/**',
    'scripts/**',
    'tests/**',
    '*.cjs',
  ],
  rules: {
    // Allow incremental typing cleanup in legacy modules without blocking CI --max-warnings 0.
    '@typescript-eslint/no-explicit-any': 'off',
    '@typescript-eslint/no-unused-vars': 'off',
    '@typescript-eslint/ban-ts-comment': 'off',
    '@typescript-eslint/no-var-requires': 'off',
    'no-unused-vars': 'off',
    'no-empty': ['error', { allowEmptyCatch: true }],
    // Catch real runtime bugs & security hazards
    'no-eval': 'error',
    'no-implied-eval': 'error',
    'no-new-func': 'error',
    'no-constant-condition': ['error', { checkLoops: false }],
    'no-useless-escape': 'off',
    'no-control-regex': 'off',
    'no-case-declarations': 'off',
    'prefer-const': 'off',
  },
}
