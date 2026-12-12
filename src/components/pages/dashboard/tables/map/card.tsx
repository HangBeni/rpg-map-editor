import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { Ruler, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { MapListItem } from '@/db/schemas/map/validation';
import { timeAgo } from '@/utils';

import { MapPreview } from './preview';

export function MapCard({
  map,
  onDelete,
}: {
  map: MapListItem;
  onDelete: () => void;
}) {
  const { i18n } = useLingui();
  const updated = timeAgo(map.updatedAt, i18n.locale);

  return (
    <div className='relative min-w-0'>
      <Link
        aria-label={`${t`Open map`}: ${map.name}`}
        className='pxl-frame block h-full min-w-0 transition-colors'
        params={{ id: map.id }}
        to='/map/$id'>
        <MapPreview
          height={9}
          map={map}
          width={16}
          className='mb-0 rounded-none border-0'
        />
        <div className={map.isOwner ? 'py-3 pr-15 pl-3' : 'p-3'}>
          <div className='flex items-center gap-2'>
            <h3
              className='min-w-0 flex-1 truncate text-base font-semibold'
              title={map.name}>
              {map.name}
            </h3>
            {map.isOwner ? (
              <Badge variant='active'>{t`Owned`}</Badge>
            ) : map.public ? (
              <Badge variant='secondary'>{t`Public`}</Badge>
            ) : (
              <Badge variant='outline'>{t`Shared`}</Badge>
            )}
          </div>
          <div className='mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground'>
            <span className='inline-flex items-center gap-1 tabular-nums'>
              <Ruler aria-hidden className='size-3' />
              {map.width} × {map.height}
            </span>
            <span>{t`Updated ${updated}`}</span>
          </div>
        </div>
      </Link>
      {map.isOwner && (
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='absolute right-2 bottom-3 size-10 text-muted-foreground hover:text-destructive'
          aria-label={t`Delete map` + ': ' + map.name}
          onClick={onDelete}>
          <Trash2 className='size-4' />
        </Button>
      )}
    </div>
  );
}
