import { useLingui } from '@lingui/react/macro';
import type { StandardSchemaV1Issue } from '@tanstack/react-form';
import type { ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface TextFieldProps extends ComponentProps<typeof Input> {
  label?: string;
  example?: string;
  optional?: boolean;
}

export function TextField(props: TextFieldProps) {
  const { t } = useLingui();
  const field = useFieldContext<string | null>();
  const fieldError: StandardSchemaV1Issue | undefined =
    field.state.meta.errors[0];
  const formError: StandardSchemaV1Issue | undefined =
    field.form.state.errors[0]?.[field.name]?.[0];
  const error = fieldError?.message || formError?.message;
  const { label, example, className, optional, ...rest } = props;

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
