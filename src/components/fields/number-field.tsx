import type { ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn, formatMaskedNumber, sanitizeMaskedNumber } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

interface NumberFieldProps extends ComponentProps<typeof Input> {
  label?: string;
  optional?: boolean;
}

export function NumberField({
  label,
  optional,
  required = !optional,
  ...props
}: NumberFieldProps) {
  const field = useFieldContext<number | null>();
  const error = getFieldErrorMessage(field);
  const { className, type: _, ...rest } = props;

  const maskedValue = formatMaskedNumber(field.state.value);
  return (
    <div className='flex flex-col gap-2'>
      {label && (
        <Label
          className={cn(
            'gap-1 text-sm leading-none font-medium',
            error && 'text-destructive'
          )}>
          {label}
          {required && <span className='text-destructive'>*</span>}
        </Label>
      )}
      <Input
        className={cn(
          'px-3 text-sm font-normal',
          error && 'border-destructive focus-visible:ring-destructive',
          className
        )}
        value={maskedValue}
        required={required}
        onChange={(event) => {
          const { value } = event.target;
          const normalized = sanitizeMaskedNumber(value);
          if (normalized === '') {
            field.handleChange(null);
            return;
          }
          const nextValue = Number(normalized);
          if (!Number.isFinite(nextValue)) return;
          if (props.max && nextValue > +props.max) return;
          if (props.min && nextValue < +props.min) return;
          if (Math.abs(nextValue) > Number.MAX_SAFE_INTEGER) return;
          field.handleChange(nextValue);
        }}
        type='text'
        {...rest}
      />
      {error && <p className='text-sm font-medium text-destructive'>{error}</p>}
    </div>
  );
}
