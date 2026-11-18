import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/utils';

interface SettingsSectionProps {
  id: string;
  icon: LucideIcon;
  title: ReactNode;
  description: string;
  children: ReactNode;
}

interface SettingsRowProps {
  title: string;
  description: string;
  value?: string;
  action: ReactNode;
  actionClassName?: string;
  children?: ReactNode;
}

export default function SettingsSection({
  id,
  icon: Icon,
  title,
  description,
  children,
}: SettingsSectionProps) {
  return (
    <section
      id={id}
      className='grid min-w-0 scroll-mt-6 gap-4 border-t py-5 md:grid-cols-[12rem_minmax(0,1fr)] md:gap-8'>
      <div className='min-w-0 space-y-1.5'>
        <div className='flex items-center gap-2'>
          <Icon aria-hidden className='size-4 shrink-0 text-muted-foreground' />
          <h2 className='flex min-w-0 items-center gap-2 text-base font-semibold wrap-break-word'>
            {title}
          </h2>
        </div>
        <p className='text-sm text-muted-foreground'>{description}</p>
      </div>
      <div className='min-w-0'>{children}</div>
    </section>
  );
}

export function SettingsRow({
  title,
  description,
  value,
  action,
  actionClassName,
  children,
}: SettingsRowProps) {
  return (
    <div className='py-3 first:pt-0 last:pb-0'>
      <div className='grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center'>
        <div className='min-w-0 space-y-1'>
          <p className='min-w-0 text-sm font-medium wrap-break-word'>
            {title}
            {value && (
              <span className='font-normal text-muted-foreground'>
                {' '}
                ({value})
              </span>
            )}
          </p>
          <p className='text-sm wrap-break-word text-muted-foreground'>
            {description}
          </p>
        </div>
        <div
          className={cn(
            'flex w-full flex-row flex-wrap items-center gap-2 sm:w-auto sm:justify-end',
            actionClassName
          )}>
          {action}
        </div>
      </div>
      {children}
    </div>
  );
}
