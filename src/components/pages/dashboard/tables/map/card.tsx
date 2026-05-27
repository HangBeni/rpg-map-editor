import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import type { Row } from '@tanstack/react-table';
import { Clock, Eye, EyeOff, Ruler, SplitSquareVertical } from 'lucide-react';
import type * as React from 'react';

import { Badge } from '@/components/ui/badge';
import type { MapMeta } from '@/db/schemas/map/validation';
import { formatDate } from '@/utils';

export function MapCard({ row }: { row: Row<MapMeta> }) {
  const { t } = useLingui();
  const map = row.original;

  return (
    <Link
      className='group relative block overflow-hidden rounded-lg border border-border/50 bg-card/80 p-4 text-card-foreground transition duration-200 hover:border-primary/30 hover:bg-card hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
      params={{ id: map.id }}
      to='/map/$id'>
      <div className='absolute inset-x-0 top-0 h-px bg-linear-to-r from-emerald-500 via-cyan-500 to-amber-400 opacity-70' />

      <div className='flex items-start justify-between gap-3'>
        <div className='min-w-0 space-y-1'>
          <p className='truncate font-semibold text-base'>{map.name}</p>
          <p className='truncate font-mono text-muted-foreground text-xs'>
            {map.id}
          </p>
        </div>
        <Badge
          className='shrink-0 gap-1 rounded-md'
          variant={map.public ? 'secondary' : 'outline'}>
          {map.public ? (
            <Eye className='size-3' />
          ) : (
            <EyeOff className='size-3' />
          )}
          {map.public ? t`Public` : t`Private`}
        </Badge>
      </div>

      <div className='mt-5 grid grid-cols-2 gap-2'>
        <MapMetric
          icon={<Ruler className='size-4' />}
          label={t`Size`}
          value={`${map.width} x ${map.height}`}
        />
        <MapMetric
          icon={<SplitSquareVertical className='size-4' />}
          label={t`Chunk`}
          value={map.chunkSize.toString()}
        />
      </div>

      <div className='mt-4 flex items-center gap-2 text-muted-foreground text-xs'>
        <Clock className='size-3.5' />
        <span>
          {t`Updated`} {formatDate(map.updatedAt, true)}
        </span>
      </div>
    </Link>
  );
}

function MapMetric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className='rounded-lg border border-border/40 bg-background/50 p-3 transition-colors group-hover:bg-background/80'>
      <div className='flex items-center gap-2 text-muted-foreground text-xs'>
        {icon}
        <span>{label}</span>
      </div>
      <p className='mt-2 font-semibold text-sm'>{value}</p>
    </div>
  );
}
