import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { serialize } from 'cookie-es';

import { localeSchema } from '@/db/schemas/locale/validation';
import { dynamicActivate } from '@/utils/lingui/i18n';

import type { Locale } from './locales';

const updateLanguage = createServerFn({ method: 'POST' })
  .inputValidator(localeSchema)
  .handler(({ data }) => {
    setResponseHeader(
      'Set-Cookie',
      serialize('locale', data, {
        path: '/',
        maxAge: 60 * 60 * 24 * 365, // 1 year
        sameSite: 'lax',
        httpOnly: true,
      })
    );
  });

export const changeLanguage = async (locale: Locale) => {
  await updateLanguage({ data: locale });
  await dynamicActivate(locale);
};
