import type { ComponentProps, ReactNode } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface TextFieldProps extends ComponentProps<typeof Input> {
  label?: ReactNode;
  example?: string;
}

export function TextField({ label, example, ...props }: TextFieldProps) {
  const field = useFieldContext<string>();
  return (
    <div className='flex flex-col gap-1'>
      {label && <Label className='py-2'>{label}</Label>}
      <Input
        className={cn({
          'border-red-400 focus-visible:ring-red-300':
            !field.state.meta.isValid,
        })}
        value={field.state.value}
        onChange={(e) => field.handleChange(e.target.value)}
        {...props}
      />
      {example && (
        <span className='text-muted-foreground text-sm'>ex.: {example}</span>
      )}
      {!field.state.meta.isValid && field.state.meta.errors[0]?.message && (
        <span className='text-red-400 text-sm'>
          {field.state.meta.errors[0]?.message}
        </span>
      )}
    </div>
  );
}
