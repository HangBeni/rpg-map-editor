import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { Ruler } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import type { MapListItem } from '@/db/schemas/map/validation';
import { timeAgo } from '@/utils';

import { MapPreview } from './preview';

export function MapCard({ map }: { map: MapListItem }) {
  const { i18n } = useLingui();
  const updated = timeAgo(map.updatedAt, i18n.locale);

  return (
    <Link
      aria-label={`${t`Open map`}: ${map.name}`}
      className='group relative block overflow-hidden rounded-xl border border-border/70 bg-card/60 p-3 transition-colors hover:border-primary/50 hover:bg-card'
      params={{ id: map.id }}
      to='/map/$id'>
      <MapPreview height={255} map={map} width={340} />
      <div className='mt-3 flex items-start justify-between gap-2'>
        <div className='min-w-0'>
          <h3 className='truncate text-sm font-semibold'>{map.name}</h3>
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
  );
}
