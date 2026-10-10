import { useLingui } from '@lingui/react/macro';
import { cva, type VariantProps } from 'class-variance-authority';
import { CheckIcon, ChevronDown } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/utils';

/** Multi-select badge variants via cva. */
const multiSelectVariants = cva('m-1 rounded-sm', {
  variants: {
    variant: {
      default: 'border-foreground/10 text-foreground bg-card hover:bg-card/80',
      secondary:
        'border-foreground/10 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-none',
      destructive:
        'border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80',
      inverted: 'inverted',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

interface MultiSelectProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof multiSelectVariants> {
  /** Options to display: label, value, optional icon. */
  options: {
    label: string;
    value: string;
    icon?: React.ComponentType<{ className?: string }>;
  }[];

  /** Called with the new selected values. */
  onValueChange: (value: string[]) => void;

  /** Default selected values (uncontrolled mode). */
  defaultValue?: string[];

  /** Selected values (controlled mode); `onValueChange` must update this. */
  value?: string[];

  /** Placeholder when nothing is selected. */
  placeholder?: string;

  /** Max items to show before summarizing the rest. */
  maxCount?: number;

  /** Make the popover modal (blocks outside interaction). */
  modalPopover?: boolean;

  /** Render as a child of the trigger. */
  asChild?: boolean;

  /** Extra class names. */
  className?: string;

  /** Show a search input to filter options. */
  enableSearch?: boolean;

  /** Search text for server-side filtering; disables client-side filtering. */
  onSearchChange?: (value: string) => void;
}

export const MultiSelect = React.forwardRef<
  HTMLButtonElement,
  MultiSelectProps
>(
  (
    {
      options,
      onValueChange,
      variant,
      placeholder,
      defaultValue = [],
      value,
      maxCount = 2,
      modalPopover = false,
      enableSearch = false,
      onSearchChange,
      className,
      ...props
    },
    ref
  ) => {
    const { t } = useLingui();
    const isControlled = value !== undefined;
    const [uncontrolledValues, setUncontrolledValues] =
      React.useState<string[]>(defaultValue);
    const selectedValues = isControlled ? value : uncontrolledValues;
    const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);

    const updateValue = (next: string[]) => {
      if (!isControlled) setUncontrolledValues(next);
      onValueChange(next);
    };

    const handleInputKeyDown = (
      event: React.KeyboardEvent<HTMLInputElement>
    ) => {
      if (event.key === 'Enter') {
        setIsPopoverOpen(true);
      } else if (
        event.key === 'Backspace' &&
        !event.currentTarget.value &&
        selectedValues.length > 0
      ) {
        updateValue(selectedValues.slice(0, -1));
      }
    };

    const toggleOption = (option: string) => {
      const next = selectedValues.includes(option)
        ? selectedValues.filter((v) => v !== option)
        : [...selectedValues, option];
      updateValue(next);
    };

    const handleClear = () => {
      updateValue([]);
    };

    const handleTogglePopover = () => {
      setIsPopoverOpen((prev) => !prev);
    };

    return (
      <Popover
        open={isPopoverOpen}
        onOpenChange={setIsPopoverOpen}
        modal={modalPopover}>
        <PopoverTrigger asChild>
          <Button
            ref={ref}
            type='button'
            {...props}
            onClick={handleTogglePopover}
            variant='outline'
            className={cn(
              'flex h-auto min-h-10 w-full items-center justify-between gap-2 rounded-sm border px-2.5 [&_svg]:pointer-events-auto',
              className
            )}>
            <div className='flex min-w-0 flex-1 flex-wrap items-center gap-1'>
              {selectedValues.length > 0 ? (
                <>
                  {selectedValues.slice(0, maxCount).map((value) => {
                    const option = options.find((o) => o.value === value);
                    const IconComponent = option?.icon;
                    return (
                      <Badge
                        key={value}
                        className={cn(
                          '[&>svg]:pointer-events-auto',
                          multiSelectVariants({ variant })
                        )}>
                        {IconComponent && (
                          <IconComponent className='mr-2 h-4 w-4' />
                        )}
                        {option?.label}
                      </Badge>
                    );
                  })}
                  {selectedValues.length > maxCount && (
                    <Badge
                      className={cn(
                        '[&>svg]:pointer-events-auto',
                        multiSelectVariants({ variant })
                      )}>
                      {maxCount === 0 && t`${selectedValues.length} selected`}
                      {maxCount > 0 &&
                        t`+ ${selectedValues.length - maxCount} more`}
                    </Badge>
                  )}
                </>
              ) : (
                <span className='truncate text-sm text-muted-foreground'>
                  {placeholder || t`Select a value`}
                </span>
              )}
            </div>
            <ChevronDown className='shrink-0 text-muted-foreground opacity-50' />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className='w-auto p-0'
          align='start'
          onEscapeKeyDown={() => setIsPopoverOpen(false)}>
          <Command shouldFilter={!onSearchChange}>
            {enableSearch && (
              <CommandInput
                placeholder={t`Search...`}
                onValueChange={onSearchChange}
                onKeyDown={handleInputKeyDown}
              />
            )}
            <CommandList>
              <CommandEmpty>{t`No results found.`}</CommandEmpty>
              <CommandGroup>
                {options.map((option) => {
                  const isSelected = selectedValues.includes(option.value);
                  return (
                    <CommandItem
                      key={option.value}
                      onSelect={() => toggleOption(option.value)}
                      className='cursor-pointer'>
                      <div
                        className={cn(
                          'mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary',
                          isSelected
                            ? 'bg-primary text-primary-foreground'
                            : 'opacity-50 [&_svg]:invisible'
                        )}>
                        <CheckIcon className='h-4 w-4' />
                      </div>
                      {option.icon && (
                        <option.icon className='mr-2 h-4 w-4 text-muted-foreground' />
                      )}
                      <span>{option.label}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
              {selectedValues.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup>
                    <div className='flex items-center justify-between'>
                      <CommandItem
                        onSelect={handleClear}
                        className='flex-1 cursor-pointer justify-center'>
                        {t`Delete all`}
                      </CommandItem>
                    </div>
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    );
  }
);

MultiSelect.displayName = 'MultiSelect';
