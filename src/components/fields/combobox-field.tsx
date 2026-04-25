import type { StandardSchemaV1Issue } from '@tanstack/react-form';
import { Check, ChevronsUpDown, Loader2, Trash2 } from 'lucide-react';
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
  getItemLabelById: (id: string) => string;
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
  queryPlaceholder: string;
  disabled?: boolean;
  modal?: boolean;
  optional?: boolean;
}

export function ComboboxField<T>(props: ComboboxFieldProps<T>) {
  const field = useFieldContext<string | null>();
  const fieldError: StandardSchemaV1Issue | undefined =
    field.state.meta.errors[0];
  const formError: StandardSchemaV1Issue | undefined =
    field.form.state.errors[0]?.[field.name]?.[0];
  const error = fieldError?.message || formError?.message;

  const [comboboxOpen, setComboboxOpen] = useState(false);
  const selectedLabel = field.state.value
    ? props.getItemLabelById(field.state.value)
    : '';

  return (
    <div className='flex flex-col gap-2'>
      {props.label && (
        <div className='flex items-center justify-between gap-2'>
          <Label
            className={cn(
              'gap-1 font-medium text-sm leading-none',
              error && 'text-destructive'
            )}>
            {props.label}
            {!props.optional && <span className='text-destructive'>*</span>}
          </Label>
        </div>
      )}
      <Popover
        open={comboboxOpen}
        onOpenChange={setComboboxOpen}
        modal={props.modal}>
        <div className='relative'>
          <PopoverTrigger asChild>
            <Button
              variant='outline'
              role='combobox'
              className={cn(
                'w-full justify-between',
                !field.state.value && 'text-muted-foreground',
                error &&
                  'border-destructive focus-visible:ring-destructive dark:border-destructive'
              )}
              disabled={props.disabled}>
              {selectedLabel || props.placeholder}

              <ChevronsUpDown className='absolute top-1/2 right-5 -translate-y-1/2 opacity-50' />
            </Button>
            {field.state.value && (
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='absolute top-1/2 right-9 h-auto -translate-y-1/2 rounded-full text-destructive opacity-50'
                disabled={props.disabled}
                onClick={(e) => {
                  e.preventDefault();
                  field.handleChange(null);
                  setComboboxOpen(false);
                }}>
                <Trash2 />
              </Button>
            )}
          </PopoverTrigger>
        </div>
        <PopoverContent className='max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) p-0'>
          <Command shouldFilter={false}>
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
                      const label = props.getItemLabelById(id);
                      const isSelected = id === field.state.value;
                      return (
                        <CommandItem
                          key={id}
                          value={id}
                          onSelect={() => {
                            if (field.state.value === id) {
                              field.handleChange(null);
                              setComboboxOpen(false);
                              return;
                            }
                            field.handleChange(id);
                            setComboboxOpen(false);
                          }}>
                          {label}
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
      {error && <p className='font-medium text-destructive text-sm'>{error}</p>}
    </div>
  );
}
