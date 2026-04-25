import { useLingui } from '@lingui/react/macro';
import type { StandardSchemaV1Issue } from '@tanstack/react-form';

import { MultiSelect } from '@/components/multi-select';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface MultiSelectFieldProps {
  label: string;
  items: {
    value: string;
    label: string;
  }[];
  disabled?: boolean;
  maxCount?: number;
  optional?: boolean;
}

export function MultiSelectField(props: MultiSelectFieldProps) {
  const { t } = useLingui();
  const field = useFieldContext<string[]>();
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
      <MultiSelect
        className={cn(
          error && 'border-destructive focus-visible:ring-destructive'
        )}
        options={props.items}
        onValueChange={(value) => field.handleChange(value)}
        defaultValue={field.state.value}
        placeholder={t`Select a value`}
        variant='inverted'
        maxCount={props.maxCount}
        disabled={props.disabled}
      />
      {error && <p className='font-medium text-destructive text-sm'>{error}</p>}
    </div>
  );
}
