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
  const { className, ...rest } = props;

  return (
    <div className='flex flex-col gap-2'>
      {label && (
        <Label
          className={cn(
            'gap-1 font-medium text-sm leading-none',
            error && 'text-destructive'
          )}>
          {label}
          {required && <span className='text-destructive'>*</span>}
        </Label>
      )}
      <Textarea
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
      {error && <p className='font-medium text-destructive text-sm'>{error}</p>}
    </div>
  );
}
