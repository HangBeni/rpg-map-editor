import { setupI18n } from '@lingui/core';
import { parse } from 'cookie-es';
import Negotiator from 'negotiator';

import { isValidLocale } from '@/db/schemas/locale/validation';
import { messages as en } from '@/locales/en.po';
import { messages as hu } from '@/locales/hu.po';

import { defaultLocale, type Locale, locales } from './locales';

const messages = { hu, en };

const getLocaleFromCookies = (request: Request) => {
  const cookie = parse(request.headers.get('cookie') ?? '');

  return cookie.locale && isValidLocale(cookie.locale) ? cookie.locale : null;
};

const getLocaleFromHeaders = (request: Request) => {
  const acceptLanguage = request.headers.get('accept-language');
  if (!acceptLanguage) return null;

  const requestLocale = new Negotiator({
    headers: { 'accept-language': acceptLanguage },
  }).language([...locales]);

  return requestLocale && isValidLocale(requestLocale) ? requestLocale : null;
};

export function getLocaleFromRequest(request?: Request) {
  if (!request) return defaultLocale;
  return (
    getLocaleFromCookies(request) ??
    getLocaleFromHeaders(request) ??
    defaultLocale
  );
}

export const getI18n = (request?: Request, opts?: { override?: Locale }) => {
  const locale =
    opts?.override ?? (request ? getLocaleFromRequest(request) : defaultLocale);
  const i18n = setupI18n({ messages, locale });
  return i18n;
};
