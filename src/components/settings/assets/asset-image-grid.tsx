import { useLingui } from '@lingui/react/macro';
import { Crop, Pencil, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { InventoryItem } from '@/trpc/routers/asset';

const CHECKERBOARD: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, var(--muted) 25%, transparent 25%), linear-gradient(-45deg, var(--muted) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--muted) 75%), linear-gradient(-45deg, transparent 75%, var(--muted) 75%)',
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
};

export function AssetImageGrid({
  items,
  onRename,
  onDelete,
  onOpenManipulator,
}: {
  items: InventoryItem[];
  onRename: (item: InventoryItem) => void;
  onDelete: (item: InventoryItem) => void;
  onOpenManipulator: (id: string) => void;
}) {
  const { t } = useLingui();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) =>
      (item.name ?? '').toLowerCase().includes(query)
    );
  }, [items, search]);

  if (items.length === 0) {
    return (
      <p className='border-y py-8 text-center text-sm text-muted-foreground'>{t`No assets yet. Use Upload to add some.`}</p>
    );
  }

  return (
    <div className='flex flex-col gap-3'>
      <div className='relative w-full sm:max-w-80'>
        <Search
          aria-hidden
          className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground'
        />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t`Search by name`}
          aria-label={t`Search by name`}
          className='h-11 pl-9 sm:h-9 pointer-coarse:h-11'
        />
      </div>

      {filtered.length === 0 ? (
        <p className='border-y py-8 text-center text-sm text-muted-foreground'>{t`No matches`}</p>
      ) : (
        <div className='grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-6'>
          {filtered.map((item) => (
            <div key={item.id} className='min-w-0'>
              <div
                className='aspect-square overflow-hidden bg-card'
                style={CHECKERBOARD}>
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt=''
                    loading='lazy'
                    decoding='async'
                    className='size-full object-contain'
                  />
                ) : null}
              </div>
              <p
                className='truncate py-2 text-sm font-medium'
                title={item.name ?? item.id}>
                {item.name ?? item.id.slice(0, 8)}
              </p>
              <div className='flex items-center'>
                <Button
                  className='size-11 sm:size-9 pointer-coarse:size-11'
                  size='icon'
                  variant='ghost'
                  aria-label={t`Rename asset`}
                  title={t`Rename asset`}
                  type='button'
                  onClick={() => onRename(item)}>
                  <Pencil className='size-3.5' />
                </Button>
                <Button
                  className='size-11 sm:size-9 pointer-coarse:size-11'
                  size='icon'
                  variant='ghost'
                  aria-label={t`Crop and rotate`}
                  title={t`Crop and rotate`}
                  type='button'
                  onClick={() => onOpenManipulator(item.id)}>
                  <Crop className='size-3.5' />
                </Button>
                <Button
                  size='icon'
                  variant='ghost'
                  aria-label={t`Delete this asset?`}
                  title={t`Delete this asset?`}
                  type='button'
                  className='size-11 text-destructive hover:text-destructive sm:size-9 pointer-coarse:size-11'
                  onClick={() => onDelete(item)}>
                  <Trash2 className='size-3.5' />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
