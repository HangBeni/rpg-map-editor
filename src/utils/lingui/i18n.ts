import { i18n } from '@lingui/core';
import { format } from 'date-fns';
import { type Locale as DateFnsLocale, enGB, hu } from 'date-fns/locale';
import type { DateRange } from 'react-day-picker';

import { isSameDate } from '..';

export const locales = ['en', 'hu'] as const;
export const defaultLocale: Locale = 'en';

export const languages: { code: Locale; label: string }[] = [
  { code: 'hu', label: 'Magyar' },
  { code: 'en', label: 'English' },
];

export const dateFnsLocales: Record<Locale, DateFnsLocale> = {
  en: enGB,
  hu,
};

export function getDateFnsLocale(locale: string): DateFnsLocale {
  return dateFnsLocales[
    Object.hasOwn(dateFnsLocales, locale) ? (locale as Locale) : defaultLocale
  ];
}

export function formatLocaleDateString(date: Date, locale: string) {
  return format(date, 'P', { locale: getDateFnsLocale(locale) });
}

export function formatLocaleTimeString(date: Date, locale: string): string {
  return format(date, 'p', { locale: getDateFnsLocale(locale) });
}

export function formatLocaleDateTimeString(date: Date, locale: string): string {
  return format(date, 'Pp', { locale: getDateFnsLocale(locale) });
}

export function formatDateRange(
  dateRange: DateRange | undefined,
  locale: string
) {
  if (!dateRange) return '';

  const from = dateRange.from ? new Date(dateRange.from) : null;
  const to = dateRange.to ? new Date(dateRange.to) : null;

  if (from && to) {
    if (isSameDate(from, to)) return formatLocaleDateString(from, locale);
    return `${formatLocaleDateString(from, locale)} - ${formatLocaleDateString(to, locale)}`;
  }

  if (from) return formatLocaleDateString(from, locale);

  if (to) return formatLocaleDateString(to, locale);

  return '';
}

/**
 * We do a dynamic import of just the catalog that we need
 * @param locale any locale string
 */
export async function dynamicActivate(locale: Locale) {
  const { messages } = await import(`../../locales/${locale}.po`);
  i18n.loadAndActivate({ locale, messages });
}

export type Locale = (typeof locales)[number];
