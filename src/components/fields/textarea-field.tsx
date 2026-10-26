import type { ComponentProps } from 'react';

import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

import { FieldLayout } from './field-layout';

interface TextareaProps extends ComponentProps<typeof Textarea> {
  label?: string;
  optional?: boolean;
  errorClassName?: string;
}

export function TextareaField({
  label,
  optional,
  required = !optional,
  ...props
}: TextareaProps) {
  const field = useFieldContext<string | null>();
  const error = getFieldErrorMessage(field);
  const {
    className,
    id = `${field.form.formId}-${field.name}`,
    errorClassName,
    ...rest
  } = props;

  return (
    <FieldLayout
      id={id}
      label={label}
      required={required}
      error={error}
      errorClassName={errorClassName}>
      <Textarea
        id={id}
        name={field.name}
        onBlur={field.handleBlur}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          'resize-none',
          error && 'border-destructive focus-visible:ring-destructive',
          className
        )}
        required={required}
        value={field.state.value ?? ''}
        onChange={(event) => {
          const { value } = event.target;
          if (optional) field.handleChange(value ? value : null);
          else field.handleChange(value);
        }}
        {...rest}
      />
    </FieldLayout>
  );
}
