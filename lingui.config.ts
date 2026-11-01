import { defineConfig } from '@lingui/cli';
import { formatter } from '@lingui/format-po';
import { createSwcExtractor } from '@lingui/native-tools';

import { locales } from './src/utils/lingui/locales';

export default defineConfig({
  sourceLocale: 'en',
  locales: [...locales],
  catalogs: [
    {
      path: '<rootDir>/src/locales/{locale}',
      include: ['src', 'emails'],
    },
  ],
  format: formatter({ origins: false }),
  extractors: [createSwcExtractor()],
  compileNamespace: 'ts',
});
