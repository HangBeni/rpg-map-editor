import { i18n } from '@lingui/core';
import { type Locale as DateFnsLocale, enGB, hu } from 'date-fns/locale';

import type { Locale } from './locales';

export const languages: { code: Locale; label: string }[] = [
  { code: 'hu', label: 'Magyar' },
  { code: 'en', label: 'English' },
];

export const dateFnsLocales: Record<Locale, DateFnsLocale> = {
  en: enGB,
  hu,
};

/** Dynamically import and activate the catalog for a locale. */
export async function dynamicActivate(locale: Locale) {
  const { messages } = await import(`../../locales/${locale}.po`);
  i18n.loadAndActivate({ locale, messages });
}
