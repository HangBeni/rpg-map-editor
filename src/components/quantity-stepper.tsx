import { useLingui } from '@lingui/react/macro';
import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils';

interface QuantityStepperProps {
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  invalid?: boolean;
  onChange: (value: number) => void;
  onBlur?: () => void;
}

export function QuantityStepper({
  value,
  min = 1,
  max,
  disabled = false,
  invalid = false,
  onChange,
  onBlur,
}: QuantityStepperProps) {
  const { t } = useLingui();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const clamp = (next: number) =>
    Math.min(Math.max(min, next), max ?? Number.POSITIVE_INFINITY);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commit = () => {
    const parsed = Number(draft);
    const next = Number.isFinite(parsed) ? clamp(Math.trunc(parsed)) : value;
    setEditing(false);
    if (next !== value) onChange(next);
    onBlur?.();
  };

  return (
    <div
      className={cn(
        'inline-flex items-stretch overflow-hidden rounded-md border bg-folio-paper font-folio-body text-sm text-folio-ink',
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
      {editing ? (
        <Input
          aria-label={t`Quantity`}
          className='h-auto w-14 rounded-none border-0 border-x border-folio-rule bg-transparent px-2 py-1.5 text-center font-folio-body text-sm font-medium text-folio-ink tabular-nums'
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
            if (event.key === 'Escape') setEditing(false);
          }}
          ref={inputRef}
          type='number'
          value={draft}
        />
      ) : (
        <button
          className='min-w-12 px-2 py-1.5 text-center font-folio-body text-sm font-medium tabular-nums hover:bg-folio-paper/70'
          disabled={disabled}
          onClick={() => {
            setDraft(String(value));
            setEditing(true);
          }}
          type='button'>
          {value}
        </button>
      )}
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
