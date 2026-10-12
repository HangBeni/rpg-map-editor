import { useLingui } from '@lingui/react/macro';
import type { ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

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
    <div className='flex flex-col gap-2'>
      {label && (
        <Label
          htmlFor={id}
          className={cn(
            'gap-1 text-sm leading-none font-medium',
            error && 'text-destructive'
          )}>
          {label}
          {required && <span className='text-destructive'>*</span>}
        </Label>
      )}

      <Input
        id={id}
        name={field.name}
        onBlur={field.handleBlur}
        aria-invalid={!!error}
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
      {error && (
        <span
          className={cn(
            'text-sm font-medium text-destructive',
            errorClassName
          )}>
          {error}
        </span>
      )}
    </div>
  );
}
