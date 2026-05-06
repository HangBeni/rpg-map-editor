import type { StandardSchemaV1Issue } from '@tanstack/react-form';
import { Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface SelectFieldProps {
  placeholder: string;
  items: {
    value: string;
    label: string;
  }[];
  label?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  optional?: boolean;
}

export function SelectField(props: SelectFieldProps) {
  const field = useFieldContext<string | null>();
  const fieldError: StandardSchemaV1Issue | undefined =
    field.state.meta.errors[0];
  const formError: StandardSchemaV1Issue | undefined =
    field.form.state.errors[0]?.[field.name]?.[0];
  const error = fieldError?.message || formError?.message;

  return (
    <div className='flex flex-col gap-2'>
      {props.label && (
        <Label
          className={cn(
            'gap-1 font-medium text-sm leading-none',
            error && 'text-destructive'
          )}>
          {props.label}
          {!props.optional && <span className='text-destructive'>*</span>}
        </Label>
      )}
      <Select
        onValueChange={(value) => field.handleChange(value)}
        defaultValue={field.state.value ?? undefined}
        disabled={props.disabled}>
        <div className='relative'>
          <SelectTrigger
            className={cn(
              props.fullWidth && 'w-full',
              error && 'border-destructive focus-visible:ring-destructive'
            )}>
            <SelectValue placeholder={props.placeholder} />
          </SelectTrigger>
          {props.optional && field.state.value && (
            <Button
              type='button'
              variant='ghost'
              size='icon'
              className='absolute top-1/2 right-8 h-auto -translate-y-1/2 rounded-full text-destructive opacity-50'
              disabled={props.disabled}
              onClick={(e) => {
                e.preventDefault();
                field.handleChange(null);
              }}>
              <Trash2 />
            </Button>
          )}
        </div>
        <SelectContent>
          {props.items.map(({ value, label }) => (
            <SelectItem value={value} key={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <p className='font-medium text-destructive text-sm'>{error}</p>}
    </div>
  );
}
