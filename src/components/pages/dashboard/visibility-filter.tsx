import { useLingui } from '@lingui/react/macro';

import { cn } from '@/utils';
import type { ItemVisibility } from '@/utils/schemas/browsing';

const optionValues = ['all', 'public', 'owned', 'shared'] as const;

export function VisibilityFilter({
  value,
  onChange,
}: {
  value: ItemVisibility;
  onChange: (value: ItemVisibility) => void;
}) {
  const { t } = useLingui();
  const labels: Record<ItemVisibility, string> = {
    all: t`All`,
    public: t`Public`,
    owned: t`Owned`,
    shared: t`Shared`,
  };

  return (
    <div
      className='flex w-full min-w-0 flex-wrap items-center border border-border/70 bg-muted/50 sm:w-auto'
      aria-label={t`Visibility`}
      role='group'>
      {optionValues.map((option) => (
        <button
          aria-pressed={value === option}
          className={cn(
            'min-h-11 flex-auto px-1.5 py-1 text-sm font-medium sm:min-h-9.5 sm:px-3',
            value === option
              ? 'bg-foreground text-background'
              : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          )}
          key={option}
          onClick={() => onChange(option)}
          type='button'>
          {labels[option]}
        </button>
      ))}
    </div>
  );
}
