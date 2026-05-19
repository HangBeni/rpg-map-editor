import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import type { Row, Table as TanstackTable } from '@tanstack/react-table';
import {
  Clock,
  Eye,
  EyeOff,
  Grid2X2,
  Ruler,
  SplitSquareVertical,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import type { MapMeta } from '@/db/schemas/map/validation';
import { cn, formatDate } from '@/utils';

interface MapTableProps {
  table: TanstackTable<MapMeta>;
  error?: string;
  onRowDoubleClick?: (row: Row<MapMeta>) => void;
  isLoading?: boolean;
  isFetching?: boolean;
}

export function MapTable(props: MapTableProps) {
  const { t } = useLingui();
  const rows = props.table.getRowModel().rows;

  if (props.error) {
    return (
      <div className='flex h-24 items-center justify-center rounded-lg border bg-destructive/10 p-4'>
        <div className='flex flex-col items-center gap-2'>
          <p className='font-medium text-destructive-foreground text-sm'>
            {t`An error occurred while loading the data.`}
          </p>
          <p className='text-destructive-foreground/80 text-sm'>
            {props.error}
          </p>
        </div>
      </div>
    );
  }

  if (props.isLoading) {
    return (
      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
        {Array.from({ length: 6 }).map((_, index) => (
          <div className='rounded-2xl border bg-card p-4 shadow-sm' key={index}>
            <div className='flex items-start justify-between gap-3'>
              <div className='space-y-2'>
                <Skeleton className='h-4 w-32' />
                <Skeleton className='h-3 w-24' />
              </div>
              <Skeleton className='h-8 w-8 rounded-full' />
            </div>
            <div className='mt-5 grid grid-cols-2 gap-2'>
              <Skeleton className='h-14 rounded-xl' />
              <Skeleton className='h-14 rounded-xl' />
            </div>
            <Skeleton className='mt-4 h-3 w-40' />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className='flex min-h-48 items-center justify-center rounded-2xl border border-dashed bg-muted/30 p-8 text-center'>
        <div className='max-w-sm space-y-2'>
          <div className='mx-auto flex size-12 items-center justify-center rounded-2xl bg-background shadow-sm'>
            <Grid2X2 className='size-5 text-muted-foreground' />
          </div>
          <p className='font-semibold text-sm'>{t`No maps found`}</p>
          <p className='text-muted-foreground text-sm'>
            {t`Create a map to see it here.`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]',
        props.isFetching && 'opacity-70 transition-opacity'
      )}>
      {rows.map((row) => {
        const map = row.original;

        return (
          <Link
            className='group relative overflow-hidden rounded-2xl border bg-card p-4 text-card-foreground shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
            key={row.id}
            onDoubleClick={() => props.onRowDoubleClick?.(row)}
            params={{ id: map.id }}
            to='/map/$id'>
            <div className='absolute inset-x-0 top-0 h-1 bg-linear-to-r from-emerald-500 via-cyan-500 to-amber-400 opacity-80' />

            <div className='flex items-start justify-between gap-3'>
              <div className='min-w-0 space-y-1'>
                <p className='truncate font-semibold text-base'>{map.name}</p>
                <p className='truncate text-muted-foreground text-xs'>
                  {map.id}
                </p>
              </div>
              <Badge
                className='shrink-0 gap-1 rounded-full'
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
      })}
    </div>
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
    <div className='rounded-xl border bg-background/70 p-3 transition-colors group-hover:bg-accent/50'>
      <div className='flex items-center gap-2 text-muted-foreground text-xs'>
        {icon}
        <span>{label}</span>
      </div>
      <p className='mt-2 font-semibold text-sm'>{value}</p>
    </div>
  );
}
