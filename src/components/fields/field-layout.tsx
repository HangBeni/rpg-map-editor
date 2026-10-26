import type { ComponentProps, ReactNode } from 'react';

import { Label } from '@/components/ui/label';
import { cn } from '@/utils';

export function FieldLayout({
  id,
  label,
  required,
  error,
  errorClassName,
  children,
  ...props
}: ComponentProps<'div'> & {
  id?: string;
  label?: string;
  required?: boolean;
  error?: string;
  errorClassName?: string;
  children: ReactNode;
}) {
  return (
    <div {...props} className={cn('flex flex-col gap-2', props.className)}>
      {label && (
        <Label
          htmlFor={id}
          className={cn(
            'gap-1 text-sm leading-none font-medium',
            error && 'text-destructive'
          )}>
          {label}
          {required && <span className='text-destructive'>*</span>}
        </Label>
      )}
      {children}
      {error && (
        <p
          id={id ? `${id}-error` : undefined}
          className={cn(
            'text-sm font-medium text-destructive',
            errorClassName
          )}>
          {error}
        </p>
      )}
    </div>
  );
}
