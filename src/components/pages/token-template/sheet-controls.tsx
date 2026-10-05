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
  title,
}: {
  actionLabel: ReactNode;
  description: ReactNode;
  icon: LucideIcon;
  onAdd: () => void;
  title: ReactNode;
  tokenType: TokenTemplateType;
}) {
  return (
    <header className='folio-section-heading flex flex-col items-start gap-2 pb-4 @lg:flex-row @lg:justify-between'>
      <div className='min-w-0'>
        <h2 className='overflow-wrap-anywhere [&>svg]: flex min-w-0 items-center gap-2 font-folio-display text-folio-heading leading-[1.4] font-semibold not-italic'>
          <Icon aria-hidden='true' className='size-4' />
          {title}
        </h2>
        <p className='mt-1 text-xs leading-[1.6]'>{description}</p>
      </div>
      <Button
        type='button'
        variant='ghost'
        size='sm'
        onClick={onAdd}
        className='shrink-0'>
        <Plus className='size-4' />
        {actionLabel}
      </Button>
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
    <p className='folio-empty min-h-24 border-t border-border py-4 text-[0.8125rem] leading-[1.7]'>
      {children}
    </p>
  );
}

export function IconButton({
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
