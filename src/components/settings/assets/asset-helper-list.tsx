import { useLingui } from '@lingui/react/macro';
import { Eye, Pencil, Play, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { InventoryItem } from '@/trpc/routers/asset';

const TYPE_LABELS: Record<string, string> = {
  text: 'Text',
  image: 'Image',
  audio: 'Audio',
};

export function AssetHelperList({
  items,
  onRename,
  onDelete,
  onPreview,
}: {
  items: InventoryItem[];
  onRename: (item: InventoryItem) => void;
  onDelete: (item: InventoryItem) => void;
  onPreview: (item: InventoryItem) => void;
}) {
  const { t } = useLingui();
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const filtered = items.filter((item) =>
    (item.name ?? '').toLowerCase().includes(query)
  );

  if (items.length === 0) {
    return (
      <p className='border-y py-8 text-center text-sm text-muted-foreground'>
        {t`No GM helpers yet. Upload a note, picture, or audio file.`}
      </p>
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
        <div className='divide-y border-y'>
          {filtered.map((item) => (
            <div key={item.id} className='flex items-center gap-3 py-3'>
              <div className='min-w-0 flex-1'>
                <p className='flex min-w-0 items-center gap-2'>
                  <span className='shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground'>
                    {t`${TYPE_LABELS[item.type] ?? item.type}`}
                  </span>
                  <span
                    className='truncate text-sm font-medium'
                    title={item.name ?? item.id}>
                    {item.name ?? item.id.slice(0, 8)}
                  </span>
                </p>
                <p className='flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground'>
                  <span className='min-w-0 wrap-anywhere'>
                    {item.mapName ?? t`Library`}
                  </span>
                  <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                </p>
              </div>
              <div className='flex shrink-0 items-center'>
                {item.type === 'audio' ? (
                  <Button
                    className='size-11 sm:size-9 pointer-coarse:size-11'
                    variant='ghost'
                    size='icon'
                    aria-label={t`Play audio`}
                    title={t`Play audio`}
                    type='button'
                    onClick={() => onPreview(item)}>
                    <Play className='size-4' />
                  </Button>
                ) : (
                  <Button
                    className='size-11 sm:size-9 pointer-coarse:size-11'
                    variant='ghost'
                    size='icon'
                    aria-label={t`View asset`}
                    title={t`View asset`}
                    type='button'
                    onClick={() => onPreview(item)}>
                    <Eye className='size-4' />
                  </Button>
                )}
                <Button
                  className='size-11 sm:size-9 pointer-coarse:size-11'
                  variant='ghost'
                  size='icon'
                  aria-label={t`Rename asset`}
                  title={t`Rename asset`}
                  type='button'
                  onClick={() => onRename(item)}>
                  <Pencil className='size-4' />
                </Button>
                <Button
                  variant='ghost'
                  size='icon'
                  className='size-11 text-destructive hover:text-destructive sm:size-9 pointer-coarse:size-11'
                  aria-label={t`Delete this asset?`}
                  title={t`Delete this asset?`}
                  type='button'
                  onClick={() => onDelete(item)}>
                  <Trash2 className='size-4' />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
