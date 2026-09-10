import { defineConfig } from 'oxfmt';

export default defineConfig({
  singleQuote: true,
  jsxSingleQuote: true,
  printWidth: 80,
  bracketSameLine: true,
  trailingComma: 'es5',
  sortImports: {
    groups: [
      ['builtin', 'external', 'unknown'],
      'internal',
      ['parent', 'sibling', 'index'],
    ],
  },
  sortTailwindcss: {
    stylesheet: 'src/styles/index.css',
    functions: ['cn'],
  },
  sortPackageJson: true,
  ignorePatterns: [
    'migrations',
    'node_modules',
    'public',
    'src/routeTree.gen.ts',
    'src/styles/index.css',
    'src/locales',
  ],
});
