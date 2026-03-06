import { i18n } from '@lingui/core';

export const locales = ['en', 'hu'] as const;

export type Locale = (typeof locales)[number];

export const isLocaleValid = (locale: string) =>
  (locales as unknown as string[]).includes(locale);

export const defaultLocale = 'en';

/**
 * We do a dynamic import of just the catalog that we need
 * @param locale any locale string
 */
export async function dynamicActivate(locale: string) {
  const { messages } = await import(`../../locales/${locale}.po`);
  i18n.loadAndActivate({ locale, messages });
}
