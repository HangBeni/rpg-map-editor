import { t } from '@lingui/core/macro';
import { z } from 'zod';

import { isInReadonlyArray } from '@/utils';
import { type Locale, locales } from '@/utils/lingui/locales';

export const localeSchema = z.enum(locales);

export function getLocaleLabel(locale: Locale) {
  if (locale === 'en') return t`English`;
  if (locale === 'hu') return t`Hungarian`;
  throw new Error(`Unknown locale: ${String(locale)}`);
}

export function isValidLocale(locale: string): locale is Locale {
  return isInReadonlyArray(locales, locale);
}
