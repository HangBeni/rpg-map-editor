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
    <div className='relative'>
      <Link
        aria-label={`${t`Open map`}: ${map.name}`}
        className='pxl-frame group relative block overflow-hidden p-3 transition-colors hover:bg-accent/40'
        params={{ id: map.id }}
        to='/map/$id'>
        <MapPreview height={140} map={map} width={200} />
        <div className='mt-3 flex items-start justify-between gap-2'>
          <div className='min-w-0'>
            <h3 className='truncate text-base font-semibold'>{map.name}</h3>
            <p className='mt-0.5 flex items-center gap-1 text-xs text-muted-foreground'>
              <Ruler className='size-3' />
              {map.width} × {map.height}
            </p>
          </div>
          {map.isOwner ? (
            <Badge variant='active'>{t`Owned`}</Badge>
          ) : map.public ? (
            <Badge variant='secondary'>{t`Public`}</Badge>
          ) : (
            <Badge variant='outline'>{t`Shared`}</Badge>
          )}
        </div>
        <p className='mt-2 text-xs text-muted-foreground'>
          {t`Updated ${updated}`}
        </p>
      </Link>
      {map.isOwner && (
        <Button
          type='button'
          variant='secondary'
          size='icon'
          className='absolute top-5 right-5'
          aria-label={t`Delete map`}
          onClick={onDelete}>
          <Trash2 className='size-4 text-destructive' />
        </Button>
      )}
    </div>
  );
}
