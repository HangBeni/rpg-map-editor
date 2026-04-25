import { defineConfig } from '@lingui/cli';
import { formatter } from '@lingui/format-po';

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
  format: formatter({ origins: false }),
  compileNamespace: 'ts',
});
