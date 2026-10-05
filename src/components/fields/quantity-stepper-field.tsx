import { useLingui } from '@lingui/react/macro';
import { Minus, Plus } from 'lucide-react';
import { useRef, useState, type ComponentProps, type FocusEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

interface QuantityStepperProps {
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  invalid?: boolean;
  onChange: (value: number) => void;
  onBlur?: () => void;
}

const stepperButtonClass =
  'grid size-7 min-h-0 place-items-center rounded-none border-0 bg-transparent text-folio-muted shadow-none hover:bg-folio-paper hover:text-folio-ink focus-visible:bg-folio-paper focus-visible:text-folio-ink';

export function QuantityStepper({
  value,
  min = 0,
  max,
  disabled = false,
  invalid = false,
  onChange,
  onBlur,
}: QuantityStepperProps) {
  const { t } = useLingui();
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const clamp = (next: number) =>
    Math.min(Math.max(min, next), max ?? Number.POSITIVE_INFINITY);

  const handleFocus = () => setExpanded(true);
  const handleBlur = (event: FocusEvent) => {
    const related = event.relatedTarget as Node | null;
    if (related && containerRef.current?.contains(related)) return;
    setExpanded(false);
    onBlur?.();
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        'inline-flex items-center overflow-hidden',
        invalid && 'border-destructive'
      )}
      onBlur={handleBlur}
      onFocus={handleFocus}>
      <div
        className={cn(
          'overflow-hidden transition-all duration-200 ease-out',
          expanded ? 'w-7 opacity-100' : 'w-0 opacity-0'
        )}>
        <Button
          aria-label={t`Decrease quantity`}
          disabled={disabled}
          onClick={() => onChange(clamp(value - 1))}
          size='icon'
          tabIndex={expanded ? 0 : -1}
          type='button'
          variant='ghost'
          className={stepperButtonClass}>
          <Minus className='size-4' />
        </Button>
      </div>
      <Input
        aria-invalid={invalid || undefined}
        aria-label={t`Quantity`}
        disabled={disabled}
        inputMode='numeric'
        max={max}
        min={min}
        onBlur={handleBlur}
        onChange={(event) => {
          const parsed = Number(event.target.value);
          if (Number.isFinite(parsed)) onChange(clamp(parsed));
        }}
        onFocus={handleFocus}
        type='number'
        value={value}
        className={cn(
          'min-h-0 w-16 appearance-none rounded-none border-0 border-b border-folio-rule bg-transparent p-0 text-center text-sm tabular-nums',
          expanded && 'border-x border-folio-rule'
        )}
      />
      <div
        className={cn(
          'overflow-hidden transition-all duration-200 ease-out',
          expanded ? 'w-7 opacity-100' : 'w-0 opacity-0'
        )}>
        <Button
          aria-label={t`Increase quantity`}
          disabled={disabled || (max !== undefined && value >= max)}
          onClick={() => onChange(clamp(value + 1))}
          size='icon'
          tabIndex={expanded ? 0 : -1}
          type='button'
          variant='ghost'
          className={stepperButtonClass}>
          <Plus className='size-4' />
        </Button>
      </div>
    </div>
  );
}

interface QuantityStepperFieldProps extends Omit<
  ComponentProps<typeof QuantityStepper>,
  'value' | 'onChange'
> {
  label?: string;
  optional?: boolean;
  wrapperClassName?: string;
}

export function QuantityStepperField({
  label,
  optional,
  wrapperClassName,
  invalid,
  ...props
}: QuantityStepperFieldProps) {
  const field = useFieldContext<number | null>();
  const error = getFieldErrorMessage(field);

  return (
    <div className={cn('flex flex-col', wrapperClassName)}>
      {label && (
        <Label
          className={cn(
            'gap-1 text-sm leading-none font-medium',
            error && 'text-destructive'
          )}>
          {label}
          {!optional && <span className='text-destructive'>*</span>}
        </Label>
      )}
      <QuantityStepper
        invalid={invalid || !!error}
        value={field.state.value ?? 0}
        onBlur={field.handleBlur}
        onChange={field.handleChange}
        {...props}
      />
      {error && <p className='text-sm font-medium text-destructive'>{error}</p>}
    </div>
  );
}
