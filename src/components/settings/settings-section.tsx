import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/utils';

interface SettingsSectionProps {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}

interface SettingsRowProps {
  title: string;
  description: string;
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
    <section id={id} className='scroll-mt-6 space-y-4'>
      <div className='space-y-1'>
        <div className='flex items-center gap-2'>
          <Icon className='size-4 text-muted-foreground' />
          <h2 className='text-base font-semibold'>{title}</h2>
        </div>
        <p className='text-sm text-muted-foreground'>{description}</p>
      </div>
      <div className='overflow-hidden rounded-lg border border-border/60 bg-card/70 shadow-sm'>
        {children}
      </div>
    </section>
  );
}

export function SettingsRow({
  title,
  description,
  action,
  actionClassName,
  children,
}: SettingsRowProps) {
  return (
    <div className='px-5 py-4 sm:px-6 sm:py-5'>
      <div className='grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center'>
        <div className='min-w-0 space-y-1'>
          <p className='text-sm font-medium'>{title}</p>
          <p className='text-sm wrap-break-word text-muted-foreground'>
            {description}
          </p>
        </div>
        <div
          className={cn(
            'flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end',
            actionClassName
          )}>
          {action}
        </div>
      </div>
      {children}
    </div>
  );
}
