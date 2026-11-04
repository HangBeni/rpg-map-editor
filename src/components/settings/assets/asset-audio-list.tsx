import { useLingui } from '@lingui/react/macro';
import { Pencil, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { InventoryItem } from '@/trpc/routers/asset';

function formatFromMime(mimeType: string | null): string {
  if (mimeType === 'audio/mpeg' || mimeType === 'audio/mp3') return 'MP3';
  if (mimeType === 'audio/wav' || mimeType === 'audio/vnd.wave') return 'WAV';
  return mimeType?.split('/')[1]?.toUpperCase() ?? '—';
}

export function AssetAudioList({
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
        {t`No audio yet. Use Upload to add some.`}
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
              {formatFromMime(item.mimeType)} ·{' '}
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
