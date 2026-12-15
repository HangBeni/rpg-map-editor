import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface SettingsSectionProps {
  id: string;
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}

interface SettingsRowProps {
  id?: string;
  title: ReactNode;
  description: ReactNode;
  action: ReactNode;
  stackOnMobile?: boolean;
}

export default function SettingsSection({
  id,
  icon: Icon,
  title,
  children,
}: SettingsSectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className='min-w-0 scroll-mt-20'>
      <h2
        id={`${id}-title`}
        className='flex items-center gap-2.5 border-b bg-sidebar px-4 py-3.5 text-lg sm:px-6'>
        <Icon aria-hidden className='size-5 text-primary' />
        {title}
      </h2>
      <div className='divide-y divide-border/60 px-4 sm:px-6'>{children}</div>
    </section>
  );
}

export function SettingsRow({
  id,
  title,
  description,
  action,
  stackOnMobile,
}: SettingsRowProps) {
  return (
    <div
      id={id}
      className={`flex min-w-0 scroll-mt-20 justify-between gap-3 py-4 ${stackOnMobile ? 'flex-col sm:flex-row sm:items-center' : 'items-center'}`}>
      <div className='min-w-0 space-y-1 wrap-anywhere'>
        <p className='font-semibold'>{title}</p>
        <div className='text-sm text-muted-foreground'>{description}</div>
      </div>
      {action}
    </div>
  );
}
