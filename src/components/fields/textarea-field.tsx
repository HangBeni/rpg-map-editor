import type { ComponentProps } from 'react';

import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

interface TextareaProps extends ComponentProps<typeof Textarea> {
  label?: string;
  optional?: boolean;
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
      <Textarea
        id={id}
        name={field.name}
        onBlur={field.handleBlur}
        aria-invalid={!!error}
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
      {error && <p className='text-sm font-medium text-destructive'>{error}</p>}
    </div>
  );
}
