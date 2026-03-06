import type { ComponentProps } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface CheckboxFieldProps extends ComponentProps<typeof Checkbox> {
  label?: string;
}

export function CheckboxField({ label, ...props }: CheckboxFieldProps) {
  const { className, ...restOfProps } = props;
  const field = useFieldContext<boolean>();
  return (
    <div className='flex w-full flex-col gap-2'>
      <div className='flex items-center gap-2'>
        <Checkbox
          className={cn(
            !field.state.meta.isValid &&
              'border-destructive text-destructive web:focus-visible:ring-destructive',
            className
          )}
          checked={field.state.value}
          onCheckedChange={(checked) => field.handleChange(!!checked)}
          {...restOfProps}
        />
        {label && (
          <Label
            className={cn(!field.state.meta.isValid && 'text-destructive')}>
            {label}
          </Label>
        )}
      </div>
      {!field.state.meta.isValid && (
        <p className='font-medium text-destructive text-sm'>
          {field.state.meta.errors[0]?.message}
        </p>
      )}
    </div>
  );
}
