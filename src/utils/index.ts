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

export const createSSOUrl = (url: string, locale: string, theme: string) => {
  const ssoUrl = new URL(url);
  ssoUrl.searchParams.set('ui_locales', locale);
  ssoUrl.searchParams.set('theme', theme);
  return ssoUrl.toString();
};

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
