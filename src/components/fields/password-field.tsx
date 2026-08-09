import { LucideEye, LucideEyeOff } from 'lucide-react';
import { type ComponentProps, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

interface PasswordFieldProps extends ComponentProps<typeof Input> {
  label?: string;
  optional?: boolean;
}

export function PasswordField({
  label,
  optional,
  ...props
}: PasswordFieldProps) {
  const field = useFieldContext<string | null>();
  const error = getFieldErrorMessage(field);

  const [showPassword, setShowPassword] = useState(false);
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
      <div className='relative'>
        <Input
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
          tabIndex={-1}
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? 'Hide' : 'Show'}>
          {showPassword ? (
            <LucideEyeOff className='size-4' />
          ) : (
            <LucideEye className='size-4' />
          )}
        </Button>
      </div>
      {error && <span className='text-destructive text-sm'>{error}</span>}
    </div>
  );
}
