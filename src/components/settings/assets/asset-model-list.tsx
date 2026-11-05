import { useLingui } from '@lingui/react/macro';
import { Eye, Pencil, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { InventoryItem } from '@/trpc/routers/asset';

function formatFromMime(mimeType: string | null): string {
  if (mimeType === 'model/gltf-binary') return 'GLB';
  if (mimeType === 'model/stl') return 'STL';
  return mimeType?.split('/')[1]?.toUpperCase() ?? '—';
}

function formatDims(item: InventoryItem): string {
  const { width, depth, height } = item;
  if (width == null && depth == null && height == null) return '';
  const fmt = (n: number | null) =>
    n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1);
  return `${fmt(width)} × ${fmt(depth)} × ${fmt(height)}`;
}

export function AssetModelList({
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

  if (items.length === 0) {
    return (
      <p className='border-y py-8 text-center text-sm text-muted-foreground'>{t`No models yet. Use Upload to add some.`}</p>
    );
  }

  return (
    <div className='divide-y border-y'>
      {items.map((item) => {
        const dims = formatDims(item);
        return (
          <div
            key={item.id}
            className='grid min-w-0 gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center'>
            <div className='min-w-0 space-y-1'>
              <div className='flex min-w-0 items-center gap-2'>
                <div className='min-w-0'>
                  <p
                    className='truncate text-sm font-medium'
                    title={item.name ?? item.id}>
                    {item.name ?? item.id.slice(0, 8)}
                  </p>
                  <p className='text-xs text-muted-foreground'>
                    {item.id.slice(0, 8)}
                  </p>
                </div>
                <Badge variant='secondary' className='shrink-0'>
                  {formatFromMime(item.mimeType)}
                </Badge>
              </div>
              {dims && (
                <p className='flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground'>
                  <span className='tabular-nums'>
                    {t`Size`}: {dims}
                  </span>
                  {item.fillsX && <span>{t`fills X`}</span>}
                  {item.fillsY && <span>{t`fills Y`}</span>}
                </p>
              )}
            </div>
            <div className='flex items-center'>
              <Button
                variant='outline'
                size='sm'
                type='button'
                className='mr-auto min-h-11 sm:mr-1 sm:min-h-9 pointer-coarse:min-h-11'
                onClick={() => onPreview(item)}>
                <Eye className='size-4' />
                {t`Preview`}
              </Button>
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
        );
      })}
    </div>
  );
}
