import type { ComponentProps } from 'react';

import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface TextareaProps extends ComponentProps<typeof Textarea> {
  label?: string;
  placeholder?: string;
}

export function TextareaField({ label, placeholder, ...props }: TextareaProps) {
  const field = useFieldContext<string | null>();
  return (
    <div className='flex flex-col gap-2'>
      {label && (
        <Label className={cn(!field.state.meta.isValid && 'text-destructive')}>
          {label}
        </Label>
      )}
      <Textarea
        value={field.state.value ?? undefined}
        onChange={(event) => field.handleChange(event.target.value)}
        placeholder={placeholder}
        className='resize-none'
        {...props}
      />
      {!field.state.meta.isValid && (
        <p className='font-medium text-destructive text-sm'>
          {field.state.meta.errors[0]?.message}
        </p>
      )}
    </div>
  );
}
