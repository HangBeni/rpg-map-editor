import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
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
import { isValidLocale } from '@/db/schemas/locale/validation';
import { addTimeStringToDate, cn, formatDate, formatTime } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';
import { dateFnsLocales } from '@/utils/lingui/i18n';
import { defaultLocale } from '@/utils/lingui/locales';

interface DateFieldProps extends ComponentProps<typeof Popover> {
  label?: string;
  time?: boolean;
  disabled?: boolean;
  calendarProps?: Omit<
    Partial<ComponentProps<typeof Calendar>>,
    'mode' | 'selected' | 'onSelect' // These fields cannot be overridden
  >;
  optional?: boolean;
}

// Computed once at module load; the 15-year window won't change during a session.
const END_MONTH = new Date(new Date().getFullYear() + 15, 11, 31);

export function DateField(props: DateFieldProps) {
  const { i18n } = useLingui();
  const [open, setOpen] = useState(false);
  const field = useFieldContext<Date | undefined>();
  const error = getFieldErrorMessage(field);
  const calendarLocale =
    dateFnsLocales[isValidLocale(i18n.locale) ? i18n.locale : defaultLocale];

  return (
    <div className='flex flex-col gap-2'>
      {props.label && (
        <Label
          className={cn(
            'gap-1 text-sm leading-none font-medium',
            error && 'text-destructive'
          )}>
          {props.label}
          {!props.optional && <span className='text-destructive'>*</span>}
        </Label>
      )}
      <Popover open={open} onOpenChange={setOpen} {...props}>
        <PopoverTrigger asChild>
          <Button
            variant='outline'
            className={cn(
              'w-full justify-start overflow-hidden pl-3 font-normal text-ellipsis whitespace-nowrap',
              !field.state.value && 'text-muted-foreground',
              error &&
                'border-destructive focus-visible:ring-destructive dark:border-destructive'
            )}
            disabled={props.disabled}>
            {field.state.value ? (
              formatDate(field.state.value, props.time)
            ) : (
              <span>{t`Select a date`}</span>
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
              if (!props.time) setOpen(false);
            }}
            locale={calendarLocale}
            captionLayout='dropdown'
            // End month must be set because caption layout is set to dropdown
            // See: https://daypicker.dev/api/interfaces/PropsBase#captionlayout
            // As a workaround, it is set to the end of the year 15 years from the current date
            endMonth={END_MONTH}
            defaultMonth={field.state.value}
            autoFocus
            {...props.calendarProps}
          />
          {props.time && field.state.value && (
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
                }}
              />
            </div>
          )}
        </PopoverContent>
      </Popover>
      {error && <p className='text-sm font-medium text-destructive'>{error}</p>}
    </div>
  );
}
