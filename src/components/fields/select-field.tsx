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
  label: string;
  placeholder: string;
  items: {
    value: string;
    label: string;
  }[];
  disabled?: boolean;
}

export function SelectField({
  label,
  placeholder,
  items,
  disabled,
}: SelectFieldProps) {
  const field = useFieldContext<string>();

  return (
    <div className='flex flex-col gap-2'>
      <Label className={cn(!field.state.meta.isValid && 'text-destructive')}>
        {label}
      </Label>
      <Select
        onValueChange={(value) => field.handleChange(value)}
        defaultValue={field.state.value}
        disabled={disabled}>
        <SelectTrigger>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {items.map(({ value, label }) => (
            <SelectItem value={value} key={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!field.state.meta.isValid && (
        <p className='font-medium text-destructive text-sm'>
          {field.state.meta.errors[0]?.message}
        </p>
      )}
    </div>
  );
}
