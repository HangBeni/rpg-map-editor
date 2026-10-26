import type { ComponentProps } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

interface CheckboxFieldProps extends ComponentProps<typeof Checkbox> {
  label?: string;
  optional?: boolean;
  className?: string;
}

export function CheckboxField(props: CheckboxFieldProps) {
  const field = useFieldContext<boolean>();
  const error = getFieldErrorMessage(field);
  const { label, optional, className, ...rest } = props;

  return (
    <div className='flex w-full flex-col gap-2'>
      <div className='flex items-center gap-2'>
        <Checkbox
          id={field.name}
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
            htmlFor={field.name}
            className={cn(
              'gap-1 text-sm leading-none font-medium',
              error && 'text-destructive'
            )}>
            {label}
            {!optional && <span className='text-destructive'>*</span>}
          </Label>
        )}
      </div>
      {error && <p className='text-sm font-medium text-destructive'>{error}</p>}
    </div>
  );
}
