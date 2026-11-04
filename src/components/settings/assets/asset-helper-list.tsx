import { useLingui } from '@lingui/react/macro';
import { Pencil, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { InventoryItem } from '@/trpc/routers/asset';

export function AssetHelperList({
  items,
  onRename,
  onDelete,
}: {
  items: InventoryItem[];
  onRename: (item: InventoryItem) => void;
  onDelete: (item: InventoryItem) => void;
}) {
  const { t } = useLingui();

  if (items.length === 0) {
    return (
      <p className='text-sm text-muted-foreground'>
        {t`No GM helpers yet. Upload them from a map's helper notes.`}
      </p>
    );
  }

  return (
    <div className='flex flex-col gap-1'>
      {items.map((item) => (
        <div
          key={item.id}
          className='flex items-center gap-3 rounded-md border p-3'>
          <div className='min-w-0 flex-1'>
            <p className='truncate font-medium'>
              {item.name ?? item.id.slice(0, 8)}
            </p>
            <p className='text-xs text-muted-foreground'>
              {item.mapName ?? item.id.slice(0, 8)} ·{' '}
              {new Date(item.createdAt).toLocaleDateString()}
            </p>
          </div>
          <Button
            variant='ghost'
            size='icon'
            className='size-9'
            onClick={() => onRename(item)}>
            <Pencil className='size-4' />
          </Button>
          <Button
            variant='ghost'
            size='icon'
            className='size-9'
            onClick={() => onDelete(item)}>
            <Trash2 className='size-4' />
          </Button>
        </div>
      ))}
    </div>
  );
}
