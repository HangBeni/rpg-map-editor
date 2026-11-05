import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/utils';

type PickerType = 'image' | 'audio';

/**
 * Lets the GM note form reuse a previously uploaded picture or audio asset
 * (Settings → Assets) instead of re-uploading it.
 *
 * Images are multi-select (a note can hold several pictures); audio is
 * single-select (a note holds one track).
 */
export function GmHelperAssetPicker({
  type,
  open,
  onOpenChange,
  selectedIds,
  onSelect,
}: {
  type: PickerType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });

  const inventory = useQuery({
    ...trpc.asset.inventory.queryOptions(),
    enabled: open,
  });
  const items = (inventory.data ?? []).filter((i) => i.type === type);

  const title =
    type === 'image' ? t`Choose saved pictures` : t`Choose a saved audio`;
  const empty =
    type === 'image'
      ? t`No saved pictures yet. Upload one from Settings → Assets.`
      : t`No saved audio yet. Upload one from Settings → Assets.`;

  const handlePick = (id: string) => {
    if (type === 'audio') {
      onSelect([id]);
      onOpenChange(false);
      return;
    }
    onSelect(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id]
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-106.25'>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {inventory.isLoading ? (
          <p className='py-4 text-center text-sm text-muted-foreground'>
            {t`Loading…`}
          </p>
        ) : items.length === 0 ? (
          <p className='py-4 text-center text-sm text-muted-foreground'>
            {empty}
          </p>
        ) : type === 'image' ? (
          <div className='grid max-h-80 grid-cols-3 gap-2 overflow-y-auto'>
            {items.map((item) => {
              const selected = selectedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type='button'
                  aria-pressed={selected}
                  onClick={() => handlePick(item.id)}
                  className={cn(
                    'h-20 w-full overflow-hidden rounded border',
                    selected
                      ? 'border-primary ring-2 ring-primary'
                      : 'border-border'
                  )}>
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.name ?? ''}
                      className='h-full w-full object-cover'
                    />
                  ) : (
                    <span className='flex h-full items-center justify-center px-1 text-xs text-muted-foreground'>
                      {item.name ?? item.id.slice(0, 8)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className='max-h-80 overflow-y-auto'>
            {items.map((item) => (
              <Button
                key={item.id}
                variant='ghost'
                className='w-full justify-start'
                onClick={() => handlePick(item.id)}>
                <span className='truncate'>
                  {item.name ?? item.id.slice(0, 8)}
                </span>
              </Button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
