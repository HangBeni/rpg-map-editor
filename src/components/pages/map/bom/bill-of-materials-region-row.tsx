import { useLingui } from '@lingui/react/macro';
import { AlertTriangle, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';
import { cn } from '@/utils';
import { getBuildRegionColor } from '@/utils/bill-of-materials';

import { ShapeIcon } from './bill-of-materials-shape-icon';

export function RegionRow({
  region,
  name,
  shape,
  size,
  warning,
  selected,
  highlighted,
  onSelect,
  onInclude,
  onRemove,
  onHover,
}: {
  region: BuildRegion;
  name: string;
  shape: string;
  size: string;
  warning: string;
  selected: boolean;
  highlighted: boolean;
  onSelect: () => void;
  onInclude: (included: boolean) => void;
  onRemove: () => void;
  onHover: (hovered: boolean) => void;
}) {
  const { t } = useLingui();
  return (
    <div
      className={cn(
        'flex items-center gap-3 px-2 py-2 transition-colors',
        highlighted && 'bg-accent'
      )}>
      <button
        type='button'
        className='flex min-w-0 flex-1 items-center gap-2.5 text-left'
        aria-pressed={selected}
        onClick={onSelect}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}>
        <span
          className='size-3 shrink-0 rounded-sm'
          style={{ backgroundColor: getBuildRegionColor(region.id) }}
        />
        <span className='min-w-0 flex-1'>
          <span className='flex items-center gap-1.5'>
            <span className='truncate font-medium'>{name}</span>
            <ShapeIcon shape={region.shape} className='size-3' />
          </span>
          <span className='mt-0.5 flex items-center gap-2 text-xs text-muted-foreground'>
            <span className='shrink-0'>{shape}</span>
            <span className='truncate'>{size}</span>
            {warning && (
              <span className='flex min-w-0 items-center gap-1 text-amber-700 dark:text-amber-400'>
                <AlertTriangle className='mt-0.5 size-3 shrink-0' />
                {warning}
              </span>
            )}
          </span>
        </span>
      </button>
      <div className='flex shrink-0 flex-col items-center gap-1'>
        <Switch
          size='sm'
          checked={region.disposition === 'included'}
          aria-label={t`Include ${name} in parts list`}
          onCheckedChange={onInclude}
        />
        <span className='text-[10px] text-muted-foreground'>
          {region.disposition === 'review'
            ? t`Review`
            : region.disposition === 'included'
              ? t`Included`
              : t`Excluded`}
        </span>
      </div>
      <Button
        type='button'
        size='icon'
        variant='ghost'
        className='size-7 shrink-0 text-muted-foreground hover:text-destructive'
        aria-label={t`Remove ${name}`}
        onClick={onRemove}>
        <Trash2 className='size-3.5' />
      </Button>
    </div>
  );
}
