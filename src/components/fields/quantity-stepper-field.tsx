import type { ComponentProps } from 'react';

import { QuantityStepper } from '@/components/quantity-stepper';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

import { FieldLayout } from './field-layout';

type QuantityStepperFieldProps = Omit<
  ComponentProps<typeof QuantityStepper>,
  'value' | 'onChange' | 'onBlur'
> & {
  label?: string;
  optional?: boolean;
  wrapperClassName?: string;
};

export function QuantityStepperField({
  label,
  optional,
  wrapperClassName,
  ...props
}: QuantityStepperFieldProps) {
  const field = useFieldContext<number | null>();
  const error = getFieldErrorMessage(field);

  return (
    <FieldLayout
      className={wrapperClassName}
      error={error}
      label={label}
      required={!optional}>
      <QuantityStepper
        invalid={!!error}
        onBlur={field.handleBlur}
        onChange={field.handleChange}
        value={field.state.value ?? 1}
        {...props}
      />
    </FieldLayout>
  );
}
