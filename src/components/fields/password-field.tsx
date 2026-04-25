import { LucideEye, LucideEyeOff } from 'lucide-react';
import { type ComponentProps, type ReactNode, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface PasswordFieldProps extends ComponentProps<typeof Input> {
  label?: ReactNode;
}

export function PasswordField({ label, ...props }: PasswordFieldProps) {
  const field = useFieldContext<string>();
  const [showPassword, setShowPassword] = useState(false);
  return (
    <div className='flex flex-col gap-1'>
      {label && <Label className='py-2'>{label}</Label>}
      <div className='relative'>
        <Input
          className={cn(
            'pr-10',
            !field.state.meta.isValid &&
              'border-red-400 focus-visible:ring-red-300'
          )}
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value)}
          type={showPassword ? 'text' : 'password'}
          {...props}
        />
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='absolute top-0 right-0 text-slate-200 hover:bg-slate-700/70 hover:text-slate-100'
          tabIndex={-1}
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? 'Hide' : 'Show'}>
          {showPassword ? (
            <LucideEyeOff className='size-6' />
          ) : (
            <LucideEye className='size-6' />
          )}
        </Button>
      </div>
      {!field.state.meta.isValid && field.state.meta.errors[0]?.message && (
        <span className='text-red-400 text-sm'>
          {field.state.meta.errors[0]?.message}
        </span>
      )}
    </div>
  );
}
