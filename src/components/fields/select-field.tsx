import { Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

import { FieldLayout } from './field-layout';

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
  onValueChange?: (value: string) => void;
}

export function SelectField(props: SelectFieldProps) {
  const field = useFieldContext<string | null>();
  const error = getFieldErrorMessage(field);
  const id = `${field.form.formId}-${field.name}`;

  return (
    <FieldLayout
      id={id}
      label={props.label}
      required={!props.optional}
      error={error}>
      <Select
        onValueChange={(value) => {
          field.handleChange(value);
          props.onValueChange?.(value);
        }}
        value={field.state.value ?? ''}
        disabled={props.disabled}>
        <div className='relative'>
          <SelectTrigger
            id={id}
            onBlur={field.handleBlur}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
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
    </FieldLayout>
  );
}
