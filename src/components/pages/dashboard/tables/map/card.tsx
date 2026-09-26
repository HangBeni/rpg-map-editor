import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import type { Row } from '@tanstack/react-table';
import { Clock, Eye, EyeOff, Ruler, SplitSquareVertical } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import type { MapListItem } from '@/db/schemas/map/validation';
import { formatDate } from '@/utils';

const JUST_CREATED_DURATION_MS = 60_000;

export function MapCard({ row }: { row: Row<MapListItem> }) {
  const { t } = useLingui();
  const map = row.original;
  const [justCreated, setJustCreated] = useState(
    () => Date.now() - map.createdAt.getTime() < JUST_CREATED_DURATION_MS
  );

  useEffect(() => {
    if (!justCreated) return;
    const remaining =
      map.createdAt.getTime() + JUST_CREATED_DURATION_MS - Date.now();
    const timeout = setTimeout(
      () => setJustCreated(false),
      Math.max(0, remaining)
    );
    return () => clearTimeout(timeout);
  }, [justCreated, map.createdAt]);

  return (
    <Link
      className='group relative block overflow-hidden rounded-lg border border-border/50 bg-card/80 p-4 text-card-foreground transition duration-200 hover:border-primary/30 hover:bg-card hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none'
      params={{ id: map.id }}
      to='/map/$id'>
      <div className='absolute inset-x-0 top-0 h-px bg-linear-to-r from-emerald-500 via-cyan-500 to-amber-400 opacity-70' />

      <div className='flex items-start justify-between gap-3'>
        <div className='min-w-0 space-y-1'>
          <p className='truncate text-base font-semibold'>{map.name}</p>
          <p className='truncate font-mono text-xs text-muted-foreground'>
            {map.id}
          </p>
        </div>
        <div className='flex shrink-0 flex-col items-end gap-1'>
          {!map.public &&
            (map.isOwner
              ? justCreated && <Badge variant='active'>{t`Just created`}</Badge>
              : map.isUnread && <Badge variant='active'>{t`New`}</Badge>)}
          <Badge
            className='gap-1 rounded-md'
            variant={map.public ? 'secondary' : 'outline'}>
            {map.public ? (
              <Eye className='size-3' />
            ) : (
              <EyeOff className='size-3' />
            )}
            {map.public ? t`Public` : t`Private`}
          </Badge>
        </div>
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

      <div className='mt-4 flex items-center gap-2 text-xs text-muted-foreground'>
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
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className='rounded-lg border border-border/40 bg-background/50 p-3 transition-colors group-hover:bg-background/80'>
      <div className='flex items-center gap-2 text-xs text-muted-foreground'>
        {icon}
        <span>{label}</span>
      </div>
      <p className='mt-2 text-sm font-semibold'>{value}</p>
    </div>
  );
}
