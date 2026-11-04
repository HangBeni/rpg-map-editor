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
      <p className='text-sm text-muted-foreground'>
        {t`No assets yet. Use Upload to add some.`}
      </p>
    );
  }

  return (
    <div className='flex flex-col gap-3'>
      <div className='relative max-w-64'>
        <Search className='absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t`Search by name`}
          className='pl-9'
        />
      </div>

      {filtered.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{t`No matches`}</p>
      ) : (
        <div
          className='grid w-full'
          style={{
            containerType: 'inline-size',
            gridTemplateColumns: 'repeat(8, minmax(0, 1fr))',
            gridAutoRows: '12.5cqw',
            gap: '1px',
            backgroundImage:
              'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
            backgroundSize: 'calc(12.5% - 1px) calc(12.5% - 1px)',
          }}>
          {filtered.map((item) => (
            <div
              key={item.id}
              className='group/cell relative min-w-0 overflow-hidden'
              style={{
                gridColumn: 'span 1',
                gridRow: 'span 1',
                ...CHECKERBOARD,
              }}>
              {item.previewUrl ? (
                <img
                  src={item.previewUrl}
                  alt=''
                  className='size-full object-cover'
                />
              ) : null}
              <div className='absolute inset-0 hidden items-center justify-center gap-1 bg-black/40 group-hover/cell:flex'>
                <Button
                  size='icon'
                  variant='ghost'
                  className='size-7'
                  onClick={() => onRename(item)}>
                  <Pencil className='size-3.5' />
                </Button>
                <Button
                  size='icon'
                  variant='ghost'
                  className='size-7'
                  onClick={() => onOpenManipulator(item.id)}>
                  <Crop className='size-3.5' />
                </Button>
                <Button
                  size='icon'
                  variant='ghost'
                  className='size-7'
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
