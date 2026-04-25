import type { StandardSchemaV1Issue } from '@tanstack/react-form';
import type { ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn, formatMaskedNumber, sanitizeMaskedNumber } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface NumberFieldProps extends ComponentProps<typeof Input> {
  label?: string;
  optional?: boolean;
}

export function NumberField({ label, optional, ...props }: NumberFieldProps) {
  const field = useFieldContext<number | null>();
  const fieldError: StandardSchemaV1Issue | undefined =
    field.state.meta.errors[0];
  const formError: StandardSchemaV1Issue | undefined =
    field.form.state.errors[0]?.[field.name]?.[0];
  const error = fieldError?.message || formError?.message;
  const { className, type: _, ...rest } = props;

  const maskedValue = formatMaskedNumber(field.state.value);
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
      <Input
        className={cn(
          'px-3 font-normal text-sm',
          error && 'border-destructive focus-visible:ring-destructive',
          className
        )}
        value={maskedValue}
        onChange={(event) => {
          const { value } = event.target;
          const normalized = sanitizeMaskedNumber(value);
          if (normalized === '') {
            field.handleChange(null);
            return;
          }
          const nextValue = Number(normalized);
          if (!Number.isFinite(nextValue)) return;
          if (Math.abs(nextValue) > Number.MAX_SAFE_INTEGER) return;
          field.handleChange(nextValue);
        }}
        type='text'
        {...rest}
      />
      {error && <p className='font-medium text-destructive text-sm'>{error}</p>}
    </div>
  );
}
