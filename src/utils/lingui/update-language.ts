import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { serialize } from 'cookie-es';

import { dynamicActivate } from '@/utils/lingui/i18n';

const updateLanguage = createServerFn({ method: 'POST' })
  .inputValidator((locale: string) => locale)
  .handler(async ({ data }) => {
    setResponseHeader(
      'Set-Cookie',
      serialize('locale', data, {
        maxAge: 30 * 24 * 60 * 60,
        path: '/',
      })
    );
  });

export const changeLanguage = async (locale: string) => {
  await updateLanguage({ data: locale });
  await dynamicActivate(locale);
};
