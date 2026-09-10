import { useLingui } from '@lingui/react/macro';
import type { Row, Table as TanstackTable } from '@tanstack/react-table';
import { flexRender } from '@tanstack/react-table';
import {
  ChevronsDown,
  ChevronsUp,
  ChevronsUpDown,
  Loader2,
  TriangleAlert,
} from 'lucide-react';
import type * as React from 'react';
import { useCallback, useEffect, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { Table, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/utils';

const LOAD_MORE_THRESHOLD = 800;

interface DataGridTableProps<TData> {
  table: TanstackTable<TData>;
  title: string;
  icon: React.ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  error?: string;
  isLoading?: boolean;
  isFetching?: boolean;
  isFetchingNextPage?: boolean;
  fetchNextPage: () => void;
  hasNextPage?: boolean;
  totalFetched: number;
  renderCard: (row: Row<TData>) => React.ReactNode;
  renderSkeleton: () => React.ReactNode;
  className?: string;
  gridClassName?: string;
  scrollClassName?: string;
}

export function DataGridTable<TData>(props: DataGridTableProps<TData>) {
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
          <p className='text-destructive-foreground text-sm font-medium'>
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
    <div
      className={cn('max-w-full min-w-0 overflow-x-hidden', props.className)}>
      <div className='flex flex-col gap-2 py-1 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex items-center gap-2'>
          <span className='text-muted-foreground'>{props.icon}</span>
          <span className='text-xs font-medium tracking-wide text-muted-foreground uppercase'>
            {props.title}
          </span>
        </div>
        <div className='flex items-center gap-2 text-xs text-muted-foreground/80'>
          {props.isFetching && !props.isLoading && (
            <span className='inline-flex items-center gap-1'>
              <Loader2 className='size-3 animate-spin' />
              {props.isFetchingNextPage ? t`Loading more` : t`Refreshing`}
            </span>
          )}
        </div>
      </div>

      <Table className='grid'>
        <TableHeader className='border-b border-border/40 bg-transparent [&_tr]:border-b-0'>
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
                        'px-3 text-xs tracking-wide uppercase',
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

      <div
        className={cn(
          'relative h-105 max-w-full overflow-y-scroll',
          props.scrollClassName
        )}
        onScroll={(event) => fetchMoreOnBottomReached(event.currentTarget)}
        ref={tableContainerRef}>
        {isEmpty ? (
          <div className='flex h-full flex-col items-center justify-center gap-2 p-8 text-center'>
            <span className='text-muted-foreground'>{props.icon}</span>
            <p className='text-sm font-semibold'>{props.emptyTitle}</p>
            <p className='text-sm text-muted-foreground'>
              {props.emptyDescription}
            </p>
          </div>
        ) : (
          <div
            className={cn(
              'grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4 py-2',
              props.gridClassName
            )}>
            {props.isLoading
              ? props.renderSkeleton()
              : rows.map((row) => props.renderCard(row))}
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
