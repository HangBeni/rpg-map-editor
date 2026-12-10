import { type LucideIcon, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import type { TokenTemplateType } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';

export function SectionHeader({
  actionLabel,
  description,
  icon: Icon,
  onAdd,
  secondaryAction,
  title,
}: {
  actionLabel: ReactNode;
  description: ReactNode;
  icon: LucideIcon;
  onAdd: () => void;
  secondaryAction?: ReactNode;
  title: ReactNode;
  tokenType: TokenTemplateType;
}) {
  return (
    <header className='flex flex-col items-start gap-2 pb-4 @lg:flex-row @lg:justify-between'>
      <div className='min-w-0'>
        <h2 className='[&>svg]: flex min-w-0 items-center gap-2 font-folio-display text-folio-heading leading-[1.4] font-semibold wrap-anywhere not-italic'>
          <Icon aria-hidden='true' className='size-4' />
          {title}
        </h2>
        <p className='mt-1 text-xs leading-[1.6]'>{description}</p>
      </div>
      <div className='flex shrink-0 flex-wrap gap-1'>
        {secondaryAction}
        <Button type='button' variant='ghost' size='sm' onClick={onAdd}>
          <Plus className='size-4' />
          {actionLabel}
        </Button>
      </div>
    </header>
  );
}

export function EmptyState({
  children,
}: {
  children: ReactNode;
  icon: LucideIcon;
  tokenType: TokenTemplateType;
}) {
  return (
    <p className='min-h-24 border-t border-border py-4 text-[0.8125rem] leading-[1.7]'>
      {children}
    </p>
  );
}

export function RemoveButton({
  className,
  label,
  onClick,
}: {
  className?: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      aria-label={label}
      title={label}
      onClick={onClick}
      type='button'
      variant='ghost'
      size='icon'
      className={cn(
        'size-8 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive',
        className
      )}>
      <Trash2 className='size-3.5' />
    </Button>
  );
}
