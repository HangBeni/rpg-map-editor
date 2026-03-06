import { hu } from 'date-fns/locale';
import { CalendarIcon } from 'lucide-react';
import { type ComponentProps, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { addTimeStringToDate, cn, formatDate, formatTime } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface DateFieldProps extends ComponentProps<typeof Popover> {
  label?: string;
  time?: boolean;
  disabled?: boolean;
}

export function DateField({ label, time, disabled, ...props }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const field = useFieldContext<Date | undefined>();
  return (
    <div className='flex flex-col gap-2'>
      {label && (
        <Label className={cn(!field.state.meta.isValid && 'text-destructive')}>
          {label}
        </Label>
      )}
      <Popover open={open} onOpenChange={setOpen} {...props}>
        <PopoverTrigger asChild>
          <Button
            variant={'outline'}
            className={cn(
              'w-full pl-3 text-left font-normal',
              !field.state.value && 'text-muted-foreground'
            )}
            disabled={disabled}>
            {field.state.value ? (
              formatDate(field.state.value, time)
            ) : (
              <span>Válasszon egy dátumot</span>
            )}
            <CalendarIcon className='ml-auto h-4 w-4 opacity-50' />
          </Button>
        </PopoverTrigger>
        <PopoverContent className='w-auto p-0' align='start'>
          <Calendar
            mode='single'
            selected={field.state.value}
            onSelect={(newDate) => {
              field.handleChange(newDate);
              if (!time) setOpen(false);
            }}
            locale={hu}
            autoFocus
          />
          {time && field.state.value && (
            <div className='p-4'>
              <Input
                type='time'
                className='mt-2'
                value={formatTime(field.state.value)}
                onChange={(selectedTime) => {
                  if (!field.state.value) return;
                  const newDate = addTimeStringToDate(
                    field.state.value,
                    selectedTime.target.value
                  );
                  field.handleChange(newDate);
                  setOpen(false);
                }}
              />
            </div>
          )}
        </PopoverContent>
      </Popover>
      {!field.state.meta.isValid && (
        <p className='font-medium text-destructive text-sm'>
          {field.state.meta.errors[0]?.message}
        </p>
      )}
    </div>
  );
}
