import { defineConfig } from 'oxlint';

export default defineConfig({
  plugins: [
    'eslint',
    'typescript',
    'unicorn',
    'oxc',
    'import',
    'node',
    'promise',
    'react',
  ],
  categories: {
    correctness: 'error',
    nursery: 'off',
    pedantic: 'off',
    perf: 'off',
    restriction: 'off',
    style: 'off',
    suspicious: 'off',
  },
  options: {
    typeAware: true,
    typeCheck: true,
    denyWarnings: true,
    reportUnusedDisableDirectives: 'error',
  },
  env: {
    builtin: true,
    node: true,
  },
  ignorePatterns: [
    'migrations',
    'node_modules',
    'public',
    'src/routeTree.gen.ts',
    'src/styles/index.css',
    'src/locales',
  ],
  rules: {
    'import/no-cycle': 'error',
    'import/newline-after-import': [
      'error',
      { count: 1, exactCount: true, considerComments: true },
    ],
    'typescript/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    'typescript/no-floating-promises': 'off',
  },
});
