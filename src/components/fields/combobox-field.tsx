import { Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import { type Dispatch, type SetStateAction, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form';

interface ComboboxFieldProps<T> {
  label: string;
  placeholder: string;
  emptyText: string;
  items: T[];
  isLoadingItems: boolean;
  getItemId: (item: T) => string;
  getItemLabel: (item: T) => string;
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
  queryPlaceholder: string;
  disabled?: boolean;
}

export function ComboboxField<T>(props: ComboboxFieldProps<T>) {
  const field = useFieldContext<string>();
  const [comboboxOpen, setComboboxOpen] = useState(false);

  return (
    <div className='flex flex-col gap-2'>
      <Label className={cn(!field.state.meta.isValid && 'text-destructive')}>
        {props.label}
      </Label>
      <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
        <PopoverTrigger asChild>
          <Button
            variant='outline'
            role='combobox'
            className={cn(
              'justify-between',
              !field.state.value && 'text-muted-foreground'
            )}
            disabled={props.disabled}>
            {field.state.value || props.placeholder}
            <ChevronsUpDown className='opacity-50' />
          </Button>
        </PopoverTrigger>
        <PopoverContent className='max-h-[--radix-popover-content-available-height] w-[--radix-popover-trigger-width] p-0'>
          <Command>
            <CommandInput
              value={props.query}
              onValueChange={(value) => props.setQuery(value)}
              placeholder={props.queryPlaceholder}
              className='h-9'
            />
            <CommandList>
              {props.isLoadingItems ? (
                <div className='flex items-center justify-center py-6'>
                  <Loader2 className='animate-spin' />
                </div>
              ) : (
                <>
                  <CommandEmpty>{props.emptyText}</CommandEmpty>
                  <CommandGroup>
                    {(props.items ?? []).map((item) => {
                      const id = props.getItemId(item);
                      const isSelected = id === field.state.value;
                      return (
                        <CommandItem
                          key={id}
                          value={id}
                          onSelect={() => {
                            field.handleChange(id);
                            setComboboxOpen(false);
                          }}>
                          {props.getItemLabel(item)}
                          <Check
                            className={cn(
                              'ml-auto',
                              isSelected ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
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
