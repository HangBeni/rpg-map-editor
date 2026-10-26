import { i18n } from '@lingui/core';
import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function addTimeStringToDate(baseDate: Date, time: string) {
  const date = new Date(baseDate);
  const [selectedHour, selectedTime] = time.split(':');
  if (!selectedHour || !selectedTime)
    throw new Error('Unexpected value when splitting time');
  date.setHours(+selectedHour, +selectedTime, 0);
  return date;
}

export const formatDate = (date: string | Date | null, dateTime?: boolean) => {
  const timeOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: dateTime ? '2-digit' : undefined,
    minute: dateTime ? '2-digit' : undefined,
  } as const;
  if (typeof date === 'string')
    return new Date(date).toLocaleString('hu', timeOptions);
  return date ? date.toLocaleString('hu', timeOptions) : '';
};

export function timeAgo(date: string | Date | null, locale = 'en'): string {
  if (!date) return '';
  const target = typeof date === 'string' ? new Date(date) : date;
  const diffMs = target.getTime() - Date.now();
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const minutes = Math.round(diffMs / 60_000);
  const hours = Math.round(diffMs / 3_600_000);
  const days = Math.round(diffMs / 86_400_000);
  if (Math.abs(minutes) < 1)
    return rtf.format(Math.round(diffMs / 1000), 'second');
  if (Math.abs(hours) < 1) return rtf.format(minutes, 'minute');
  if (Math.abs(days) < 1) return rtf.format(hours, 'hour');
  if (Math.abs(days) < 45) return rtf.format(days, 'day');
  if (Math.abs(Math.round(days / 30)) < 12)
    return rtf.format(Math.round(days / 30), 'month');
  return rtf.format(Math.round(days / 365), 'year');
}

export const formatTime = (date: string | Date | null) => {
  const timeOptions = {
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  } as const;
  if (typeof date === 'string')
    return new Date(date).toLocaleTimeString('hu', timeOptions);
  return date ? date.toLocaleTimeString('hu', timeOptions) : '';
};

export const sanitizeMaskedNumber = (value: string) => {
  return value.replace(/\D/g, '');
};

export const formatMaskedNumber = (value: number | null | undefined) => {
  if (value === null || value === undefined) return '';
  if (!Number.isFinite(value)) return '';
  return value.toLocaleString(i18n.locale, { maximumFractionDigits: 0 });
};

export function isSameDate(date1: Date, date2: Date) {
  return (
    date1.getFullYear() === date2.getFullYear() &&
    date1.getMonth() === date2.getMonth() &&
    date1.getDate() === date2.getDate()
  );
}

export function isInReadonlyArray<T>(values: readonly T[], item: T) {
  return values.includes(item);
}
