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
}

export function MultiSelectField({
  label,
  items,
  disabled,
}: MultiSelectFieldProps) {
  const field = useFieldContext<string[]>();

  return (
    <div className='flex flex-col gap-2'>
      <Label className={cn(!field.state.meta.isValid && 'text-destructive')}>
        {label}
      </Label>
      <MultiSelect
        options={items}
        onValueChange={(value) => field.handleChange(value)}
        defaultValue={field.state.value}
        placeholder='Válasszon a listából'
        variant='inverted'
        disabled={disabled}
      />
      {!field.state.meta.isValid && (
        <p className='font-medium text-destructive text-sm'>
          {field.state.meta.errors[0]?.message}
        </p>
      )}
    </div>
  );
}
