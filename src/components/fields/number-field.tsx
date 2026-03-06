import type { ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface NumberFieldProps extends ComponentProps<typeof Input> {
  label?: string;
}

export function NumberField({ label, ...props }: NumberFieldProps) {
  const { className, type: _, ...restOfProps } = props;
  const field = useFieldContext<number | null>();

  return (
    <div className='flex w-full flex-col gap-2'>
      {label && (
        <Label className={cn(!field.state.meta.isValid && 'text-destructive')}>
          {label}
        </Label>
      )}
      <Input
        className={cn(
          !field.state.meta.isValid &&
            'border-destructive web:focus-visible:ring-destructive',
          className
        )}
        value={field.state.value ?? ''}
        onChange={(event) => {
          const { value } = event.target;
          if (value === '') field.handleChange(null);
          else field.handleChange(Number(value));
        }}
        type='number'
        {...restOfProps}
      />
      {!field.state.meta.isValid && (
        <p className='font-medium text-destructive text-sm'>
          {field.state.meta.errors[0]?.message}
        </p>
      )}
    </div>
  );
}
