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

/**
 * Variants for the multi-select component to handle different styles.
 * Uses class-variance-authority (cva) to define different styles based on "variant" prop.
 */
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

/**
 * Props for MultiSelect component
 */
interface MultiSelectProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof multiSelectVariants> {
  /**
   * An array of option objects to be displayed in the multi-select component.
   * Each option object has a label, value, and an optional icon.
   */
  options: {
    /** The text to display for the option. */
    label: string;
    /** The unique value associated with the option. */
    value: string;
    /** Optional icon component to display alongside the option. */
    icon?: React.ComponentType<{ className?: string }>;
  }[];

  /**
   * Callback function triggered when the selected values change.
   * Receives an array of the new selected values.
   */
  onValueChange: (value: string[]) => void;

  /** The default selected values when the component mounts (uncontrolled mode). */
  defaultValue?: string[];

  /**
   * The selected values (controlled mode). When provided, the component is
   * controlled and `onValueChange` must update this value.
   */
  value?: string[];

  /**
   * Placeholder text to be displayed when no values are selected.
   * Optional, defaults to "Select options".
   */
  placeholder?: string;

  /**
   * Maximum number of items to display. Extra selected items will be summarized.
   * Optional, defaults to 2.
   */
  maxCount?: number;

  /**
   * The modality of the popover. When set to true, interaction with outside elements
   * will be disabled and only popover content will be visible to screen readers.
   * Optional, defaults to false.
   */
  modalPopover?: boolean;

  /**
   * If true, renders the multi-select component as a child of another component.
   * Optional, defaults to false.
   */
  asChild?: boolean;

  /**
   * Additional class names to apply custom styles to the multi-select component.
   * Optional, can be used to add custom styles.
   */
  className?: string;

  /**
   * Whether to enable the search functionality in the popover. If true, a search input will be displayed allowing users to filter options.
   * Optional, defaults to false.
   */
  enableSearch?: boolean;

  /**
   * Callback triggered with the current search text for server-side search.
   * When provided, client-side filtering is disabled and the parent is
   * expected to fetch and pass filtered `options`.
   * Optional.
   */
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
          <Command
            onValueChange={onSearchChange}
            shouldFilter={!onSearchChange}>
            {enableSearch && (
              <CommandInput
                placeholder={t`Search...`}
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
