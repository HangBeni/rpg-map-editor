import type { ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { cn, formatMaskedNumber, sanitizeMaskedNumber } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

import { FieldLayout } from './field-layout';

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
  const {
    className,
    type: _,
    id = `${field.form.formId}-${field.name}`,
    ...rest
  } = props;

  const maskedValue = formatMaskedNumber(field.state.value);
  return (
    <FieldLayout id={id} label={label} required={required} error={error}>
      <Input
        id={id}
        name={field.name}
        onBlur={field.handleBlur}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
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
    </FieldLayout>
  );
}
