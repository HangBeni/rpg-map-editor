import { useLingui } from '@lingui/react/macro';
import { LucideEye, LucideEyeOff } from 'lucide-react';
import { type ComponentProps, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

import { FieldLayout } from './field-layout';

interface PasswordFieldProps extends ComponentProps<typeof Input> {
  label?: string;
  optional?: boolean;
}

export function PasswordField({
  label,
  optional,
  id: providedId,
  ...props
}: PasswordFieldProps) {
  const { t } = useLingui();
  const field = useFieldContext<string | null>();
  const error = getFieldErrorMessage(field);
  const id = providedId ?? `${field.form.formId}-${field.name}`;

  const [showPassword, setShowPassword] = useState(false);
  return (
    <FieldLayout id={id} label={label} required={!optional} error={error}>
      <div className='relative'>
        <Input
          id={id}
          name={field.name}
          onBlur={field.handleBlur}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            'pr-10',
            error && 'border-destructive focus-visible:ring-destructive'
          )}
          value={field.state.value ?? ''}
          onChange={(e) => {
            const { value } = e.target;
            if (optional) field.handleChange(value ? value : null);
            else field.handleChange(value);
          }}
          type={showPassword ? 'text' : 'password'}
          {...props}
        />
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='absolute top-0 right-0'
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? t`Hide password` : t`Show password`}>
          {showPassword ? (
            <LucideEyeOff className='size-4' />
          ) : (
            <LucideEye className='size-4' />
          )}
        </Button>
      </div>
    </FieldLayout>
  );
}
