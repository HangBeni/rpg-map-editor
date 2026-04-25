import type { StandardSchemaV1Issue } from '@tanstack/react-form';
import type { ComponentProps } from 'react';

import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface TextareaProps extends ComponentProps<typeof Textarea> {
  label?: string;
  optional?: boolean;
}

export function TextareaField({ label, optional, ...props }: TextareaProps) {
  const field = useFieldContext<string | null>();
  const fieldError: StandardSchemaV1Issue | undefined =
    field.state.meta.errors[0];
  const formError: StandardSchemaV1Issue | undefined =
    field.form.state.errors[0]?.[field.name]?.[0];
  const error = fieldError?.message || formError?.message;

  return (
    <div className='flex flex-col gap-2'>
      {label && (
        <Label
          className={cn(
            'gap-1 font-medium text-sm leading-none',
            error && 'text-destructive'
          )}>
          {label}
          {!optional && <span className='text-destructive'>*</span>}
        </Label>
      )}
      <Textarea
        className={cn(
          'resize-none',
          error && 'border-destructive focus-visible:ring-destructive'
        )}
        value={field.state.value ?? ''}
        onChange={(event) => {
          const { value } = event.target;
          if (optional) field.handleChange(value ? value : null);
          else field.handleChange(value);
        }}
        {...props}
      />
      {error && <p className='font-medium text-destructive text-sm'>{error}</p>}
    </div>
  );
}
