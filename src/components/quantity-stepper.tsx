import { useLingui } from '@lingui/react/macro';
import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils';

interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  invalid?: boolean;
  onBlur?: () => void;
  stretch?: boolean;
}

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
  disabled = false,
  invalid = false,
  onBlur,
  stretch = true,
}: QuantityStepperProps) {
  const { t } = useLingui();
  // A draft only exists while the user is typing; otherwise the display
  // follows `value`, so external changes (e.g. quick actions) show up here.
  const [draft, setDraft] = useState<string | null>(null);

  const clamp = (next: number) =>
    Math.min(Math.max(min, next), max ?? Number.POSITIVE_INFINITY);

  const commit = () => {
    const parsed = Number(draft ?? value);
    const next = Number.isFinite(parsed) ? clamp(Math.trunc(parsed)) : value;
    if (next !== value) onChange(next);
    setDraft(null);
    onBlur?.();
  };

  return (
    <div
      className={cn(
        'items-stretch overflow-hidden rounded-md border bg-folio-paper font-folio-body text-sm text-folio-ink',
        stretch ? 'flex w-full' : 'inline-flex',
        invalid && 'border-destructive'
      )}>
      <Button
        aria-label={t`Decrease`}
        className='h-auto w-8 shrink-0 rounded-none border-0 border-r border-folio-rule bg-transparent px-0 py-1.5 shadow-none hover:bg-folio-paper/70 hover:text-folio-ink'
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - 1))}
        type='button'
        variant='ghost'>
        <Minus className='size-4' aria-hidden='true' />
      </Button>

      <Input
        aria-label={t`Quantity`}
        className={cn(
          'h-auto w-14 rounded-none border-0 border-x border-folio-rule bg-transparent px-2 py-1.5 text-center font-folio-body text-sm font-medium text-folio-ink tabular-nums',
          stretch && 'w-full'
        )}
        inputMode='numeric'
        max={max}
        min={min}
        onBlur={commit}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          }
        }}
        type='number'
        value={draft ?? value.toString()}
      />

      <Button
        aria-label={t`Increase`}
        className='h-auto w-8 shrink-0 rounded-none border-0 border-l border-folio-rule bg-transparent px-0 py-1.5 shadow-none hover:bg-folio-paper/70 hover:text-folio-ink'
        disabled={disabled || (max !== undefined && value >= max)}
        onClick={() => onChange(clamp(value + 1))}
        type='button'
        variant='ghost'>
        <Plus className='size-4' aria-hidden='true' />
      </Button>
    </div>
  );
}
