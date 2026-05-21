import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import type { Row, Table as TanstackTable } from '@tanstack/react-table';
import { flexRender } from '@tanstack/react-table';
import {
  ChevronsDown,
  ChevronsUp,
  ChevronsUpDown,
  Clock,
  Eye,
  EyeOff,
  Grid2X2,
  Loader2,
  Ruler,
  SplitSquareVertical,
  TriangleAlert,
} from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { MapMeta } from '@/db/schemas/map/validation';
import { cn, formatDate } from '@/utils';

const LOAD_MORE_THRESHOLD = 800;

interface MapTableProps {
  table: TanstackTable<MapMeta>;
  error?: string;
  onRowDoubleClick?: (row: Row<MapMeta>) => void;
  isLoading?: boolean;
  isFetching?: boolean;
  isFetchingNextPage?: boolean;
  fetchNextPage: () => void;
  hasNextPage?: boolean;
  totalFetched: number;
  totalRowCount: number;
}

export function MapTable(props: MapTableProps) {
  const { t } = useLingui();
  const rows = props.table.getRowModel().rows;
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const fetchMoreOnBottomReached = useCallback(
    (container?: HTMLDivElement | null) => {
      if (!container) return;

      const { scrollHeight, scrollTop, clientHeight } = container;
      const distanceToBottom = scrollHeight - scrollTop - clientHeight;

      if (
        distanceToBottom < LOAD_MORE_THRESHOLD &&
        !props.isFetching &&
        props.hasNextPage
      ) {
        props.fetchNextPage();
      }
    },
    [props.fetchNextPage, props.hasNextPage, props.isFetching]
  );

  useEffect(() => {
    if (props.isLoading || props.totalFetched === 0) return;

    fetchMoreOnBottomReached(tableContainerRef.current);
  }, [fetchMoreOnBottomReached, props.isLoading, props.totalFetched]);

  if (props.error) {
    return (
      <div className='flex h-24 items-center justify-center rounded-lg border bg-destructive/10 p-4'>
        <div className='flex flex-col items-center gap-2 text-center'>
          <TriangleAlert className='size-5 text-destructive' />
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

  const isEmpty = !props.isLoading && rows.length === 0;

  return (
    <div className='min-w-0 max-w-full overflow-x-hidden'>
      <div className='flex flex-col gap-2 py-1 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex items-center gap-2'>
          <Grid2X2 className='size-4 text-muted-foreground' />
          <span className='font-medium text-muted-foreground text-xs uppercase tracking-wide'>
            {t`Maps`}
          </span>
        </div>
        <div className='flex items-center gap-2 text-muted-foreground/80 text-xs'>
          {props.isFetching && !props.isLoading && (
            <span className='inline-flex items-center gap-1'>
              <Loader2 className='size-3 animate-spin' />
              {props.isFetchingNextPage ? t`Loading more` : t`Refreshing`}
            </span>
          )}
        </div>
      </div>

      {!isEmpty && (
        <Table className='grid'>
          <TableHeader className='border-border/40 border-b bg-transparent [&_tr]:border-b-0'>
            {props.table.getHeaderGroups().map((headerGroup) => (
              <TableRow
                className='flex hover:bg-transparent'
                key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    className='flex h-9 items-center text-left font-medium'
                    key={header.id}
                    style={{ flexBasis: header.getSize(), minWidth: 0 }}>
                    {header.isPlaceholder ? null : (
                      <Button
                        className={cn(
                          'px-3 text-xs uppercase tracking-wide',
                          !header.column.getCanSort() && 'cursor-default'
                        )}
                        disabled={!header.column.getCanSort()}
                        onClick={header.column.getToggleSortingHandler()}
                        type='button'
                        variant='ghost'>
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                        <SortIcon sort={header.column.getIsSorted()} />
                      </Button>
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
        </Table>
      )}

      <div
        className='relative h-[calc(100dvh-10rem)] max-w-full overflow-y-scroll'
        onScroll={(event) => fetchMoreOnBottomReached(event.currentTarget)}
        ref={tableContainerRef}>
        {isEmpty ? (
          <div className='flex h-full items-center justify-center p-8 text-center'>
            <Grid2X2 className='size-5 text-muted-foreground' />
            <p className='font-semibold text-sm'>{t`No maps found`}</p>
            <p className='text-muted-foreground text-sm'>
              {t`Create a map or change filters to see results here.`}
            </p>
          </div>
        ) : (
          <div className='grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4 py-2'>
            {props.isLoading ? (
              <MapTableSkeleton />
            ) : (
              rows.map((row) => (
                <MapCardRow
                  key={row.id}
                  onDoubleClick={() => props.onRowDoubleClick?.(row)}
                  row={row}
                />
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SortIcon({ sort }: { sort: false | 'asc' | 'desc' }) {
  if (sort === 'asc') {
    return <ChevronsUp className='size-3.5' />;
  }

  if (sort === 'desc') {
    return <ChevronsDown className='size-3.5' />;
  }

  return <ChevronsUpDown className='size-3.5 opacity-50' />;
}

function MapTableSkeleton() {
  return Array.from({ length: 5 }).map((_, index) => (
    <div
      className='rounded-lg border border-border/50 bg-card/80 p-4 shadow-xs'
      key={`map-skeleton-${index}`}>
      <div className='flex items-start justify-between gap-3'>
        <div className='space-y-2'>
          <Skeleton className='h-4 w-32' />
          <Skeleton className='h-3 w-48' />
        </div>
        <Skeleton className='h-6 w-20 rounded-md' />
      </div>
      <div className='mt-5 grid grid-cols-2 gap-2'>
        <Skeleton className='h-14 rounded-lg' />
        <Skeleton className='h-14 rounded-lg' />
      </div>
      <Skeleton className='mt-4 h-3 w-40' />
    </div>
  ));
}

function MapCardRow({
  onDoubleClick,
  row,
}: {
  onDoubleClick?: () => void;
  row: Row<MapMeta>;
}) {
  const { t } = useLingui();
  const map = row.original;

  return (
    <Link
      className='group relative block overflow-hidden rounded-lg border border-border/50 bg-card/80 p-4 text-card-foreground transition duration-200 hover:border-primary/30 hover:bg-card hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
      onDoubleClick={onDoubleClick}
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
