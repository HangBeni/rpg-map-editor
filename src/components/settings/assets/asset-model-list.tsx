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
      <p className='text-sm text-muted-foreground'>
        {t`No models yet. Use Upload to add some.`}
      </p>
    );
  }

  return (
    <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
      {items.map((item) => {
        const dims = formatDims(item);
        return (
          <div
            key={item.id}
            className='flex flex-col gap-3 rounded-lg border p-4'>
            <div className='flex items-start justify-between gap-2'>
              <div className='min-w-0'>
                <p className='truncate font-medium'>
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
              <p className='text-sm text-muted-foreground'>
                {t`Size`}: {dims}
                {item.fillsX && ` · ${t`fills X`}`}
                {item.fillsY && ` · ${t`fills Y`}`}
              </p>
            )}
            <div className='mt-auto flex items-center gap-2'>
              <Button
                variant='outline'
                size='sm'
                onClick={() => onPreview(item)}>
                <Eye className='size-4' />
                {t`Preview`}
              </Button>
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
          </div>
        );
      })}
    </div>
  );
}
