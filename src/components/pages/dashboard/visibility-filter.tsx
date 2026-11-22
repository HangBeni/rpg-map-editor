import { t } from '@lingui/core/macro';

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
  const labels: Record<ItemVisibility, string> = {
    all: t`All`,
    public: t`Public`,
    owned: t`Owned`,
    shared: t`Shared`,
  };

  return (
    <div
      className='col-span-2 flex min-w-0 flex-wrap items-center gap-1 rounded-lg border border-border/60 bg-background/50 p-1'
      role='tablist'>
      {optionValues.map((option) => (
        <button
          aria-selected={value === option}
          className={cn(
            'min-h-10 flex-1 rounded-md px-2 py-1 text-sm font-medium transition-colors sm:min-h-0 sm:flex-none sm:px-3',
            value === option
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground'
          )}
          key={option}
          onClick={() => onChange(option)}
          role='tab'
          type='button'>
          {labels[option]}
        </button>
      ))}
    </div>
  );
}
