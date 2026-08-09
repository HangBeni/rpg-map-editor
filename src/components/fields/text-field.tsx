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
}

export function TextField(props: TextFieldProps) {
  const { t } = useLingui();
  const field = useFieldContext<string | null>();
  const error = getFieldErrorMessage(field);
  const {
    label,
    example,
    className,
    optional,
    required = !optional,
    ...rest
  } = props;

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

      <Input
        className={cn(
          'px-3 font-normal text-sm',
          error && 'border-destructive focus-visible:ring-destructive',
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
        <span className='mt-1 text-muted-foreground text-xs'>
          {t`ex.: ${example}`}
        </span>
      )}
      {error && (
        <span className='font-medium text-destructive text-sm'>{error}</span>
      )}
    </div>
  );
}
