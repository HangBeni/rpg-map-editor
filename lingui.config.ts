import { defineConfig } from '@lingui/cli';

import { locales } from './src/utils/lingui/i18n';

export default defineConfig({
  sourceLocale: 'en',
  locales: [...locales],
  catalogs: [
    {
      path: '<rootDir>/src/locales/{locale}',
      include: ['src', 'emails'],
    },
  ],
});
