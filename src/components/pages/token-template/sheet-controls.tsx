import { type LucideIcon, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { TokenTemplateType } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import {
  tokenTypeEditorAccentClasses,
  tokenTypeEditorSurfaceClasses,
} from '@/utils/token-sheet-styles';

export function SectionHeader({
  actionLabel,
  description,
  icon: Icon,
  onAdd,
  title,
  tokenType,
}: {
  actionLabel: ReactNode;
  description: ReactNode;
  icon: LucideIcon;
  onAdd: () => void;
  title: ReactNode;
  tokenType: TokenTemplateType;
}) {
  return (
    <div className='flex flex-col justify-between gap-3 pb-3 sm:flex-row sm:items-center'>
      <div className='flex min-w-0 items-start gap-3'>
        <div
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-md border bg-linear-to-br shadow-xs',
            tokenTypeEditorAccentClasses
          )}
          data-token-type={tokenType}>
          <Icon className='size-5' />
        </div>
        <div className='min-w-0'>
          <h2 className='text-lg leading-tight font-semibold text-foreground'>
            {title}
          </h2>
          <p className='mt-1 text-sm text-muted-foreground'>{description}</p>
        </div>
      </div>
      <Button
        className={cn(
          'h-10 w-full shrink-0 bg-background/80 sm:w-auto',
          tokenTypeEditorAccentClasses
        )}
        data-token-type={tokenType}
        onClick={onAdd}
        type='button'
        variant='outline'>
        <Plus className='size-4' />
        {actionLabel}
      </Button>
    </div>
  );
}

export function EmptyState({
  children,
  icon: Icon,
  tokenType,
}: {
  children: ReactNode;
  icon: LucideIcon;
  tokenType: TokenTemplateType;
}) {
  return (
    <div
      className={cn(
        'mt-4 rounded-lg border border-dashed bg-linear-to-br from-card via-card to-muted/40 px-4 py-10 text-center text-sm text-muted-foreground shadow-inner',
        tokenTypeEditorSurfaceClasses
      )}
      data-token-type={tokenType}>
      <div
        className={cn(
          'mx-auto mb-3 flex size-12 items-center justify-center rounded-md border',
          tokenTypeEditorAccentClasses
        )}
        data-token-type={tokenType}>
        <Icon className='size-5' />
      </div>
      <p>{children}</p>
    </div>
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
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          className={cn(
            'size-9 border border-border/70 bg-background/80 text-muted-foreground shadow-xs hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive',
            className
          )}
          onClick={onClick}
          size='icon'
          type='button'
          variant='ghost'>
          <Trash2 className='size-4' />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
