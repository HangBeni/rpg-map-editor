import type { StandardSchemaV1Issue } from '@tanstack/react-form';
import type { ComponentProps } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface CheckboxFieldProps extends ComponentProps<typeof Checkbox> {
  label?: string;
  optional?: boolean;
  className?: string;
}

export function CheckboxField(props: CheckboxFieldProps) {
  const field = useFieldContext<boolean>();
  const fieldError: StandardSchemaV1Issue | undefined =
    field.state.meta.errors[0];
  const formError: StandardSchemaV1Issue | undefined =
    field.form.state.errors[0]?.[field.name]?.[0];
  const error = fieldError?.message || formError?.message;
  const { label, optional, className, ...rest } = props;

  return (
    <div className='flex w-full flex-col gap-2'>
      <div className='flex items-center gap-2'>
        <Checkbox
          className={cn(
            error &&
              'border-destructive text-destructive focus-visible:ring-destructive',
            className
          )}
          checked={field.state.value}
          onCheckedChange={(checked) => field.handleChange(!!checked)}
          {...rest}
        />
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
      </div>
      {error && <p className='font-medium text-destructive text-sm'>{error}</p>}
    </div>
  );
}
