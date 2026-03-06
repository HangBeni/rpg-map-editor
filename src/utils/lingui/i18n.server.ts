import { setupI18n } from '@lingui/core';
import { setResponseHeader } from '@tanstack/react-start/server';
import { parse, serialize } from 'cookie-es';

import { messages as en } from '@/locales/en.po';
import { messages as hu } from '@/locales/hu.po';
import { defaultLocale, isLocaleValid } from '@/utils/lingui/i18n';

const messages = {
  hu,
  en,
};

export function getLocaleFromRequest(request?: Request) {
  if (!request) {
    return defaultLocale;
  }

  const cookie = parse(request.headers.get('cookie') ?? '');

  const url = new URL(request.url);
  const queryLocale = url.searchParams.get('locale') ?? '';

  if (isLocaleValid(queryLocale)) {
    setResponseHeader(
      'Set-Cookie',
      serialize('locale', queryLocale, {
        maxAge: 30 * 24 * 60 * 60,
        path: '/',
      })
    );

    return queryLocale;
  }

  if (cookie.locale && isLocaleValid(cookie.locale)) {
    return cookie.locale;
  }

  // Mostly used for API requests
  const acceptLanguage = request.headers.get('accept-language');
  if (acceptLanguage && isLocaleValid(acceptLanguage)) {
    return acceptLanguage;
  }

  setResponseHeader(
    'Set-Cookie',
    serialize('locale', defaultLocale, {
      maxAge: 30 * 24 * 60 * 60,
      path: '/',
    })
  );

  return defaultLocale;
}

export const getI18n = (request?: Request) => {
  const locale = getLocaleFromRequest(request);
  const i18n = setupI18n({ messages, locale });
  return i18n;
};
