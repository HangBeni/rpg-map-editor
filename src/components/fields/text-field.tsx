import { useLingui } from '@lingui/react/macro';
import type { ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

import { FieldLayout } from './field-layout';

interface TextFieldProps extends ComponentProps<typeof Input> {
  label?: string;
  example?: string;
  optional?: boolean;
  errorClassName?: string;
}

export function TextField(props: TextFieldProps) {
  const { t } = useLingui();
  const field = useFieldContext<string | null>();
  const error = getFieldErrorMessage(field);
  const {
    id = `${field.form.formId}-${field.name}`,
    label,
    example,
    className,
    errorClassName,
    optional,
    required = !optional,
    ...rest
  } = props;

  return (
    <FieldLayout
      id={id}
      label={label}
      required={required}
      error={error}
      errorClassName={errorClassName}>
      <Input
        id={id}
        name={field.name}
        onBlur={field.handleBlur}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          'px-3 text-sm font-normal',
          error && 'border-destructive! focus-visible:ring-destructive',
          className
        )}
        required={required}
        value={field.state.value ?? ''}
        onChange={(e) => {
          const { value } = e.target;
          if (optional) field.handleChange(value ? value : null);
          else field.handleChange(value);
        }}
        {...rest}
      />

      {example && (
        <span className='mt-1 text-xs text-muted-foreground'>
          {t`ex.: ${example}`}
        </span>
      )}
    </FieldLayout>
  );
}
