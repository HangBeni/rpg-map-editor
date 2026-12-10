import { t } from '@lingui/core/macro';
import type { InfiniteData } from '@tanstack/react-query';
import {
  ArrowDownWideNarrow,
  RefreshCw,
  Search,
  TriangleAlert,
} from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { useEffect, useMemo, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils';
import type { ItemVisibility } from '@/utils/schemas/browsing';

import { VisibilityFilter } from './visibility-filter';

export type SectionGridSortOption = { value: string; label: string };

// Structural subset of a TanStack Query infinite result, loose enough to
// accept tRPC infinite queries while still inferring the row type from `data`.
type InfiniteQueryLike<TData> = {
  data?: InfiniteData<{ data: TData[] }>;
  isPending: boolean;
  isError: boolean;
  error: { message?: string } | null;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  hasNextPage?: boolean;
  fetchNextPage: () => Promise<unknown>;
  refetch: () => Promise<unknown>;
};

export function SectionGrid<TData>({
  icon: Icon,
  title,
  visibility,
  onVisibilityChange,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  searchAriaLabel,
  sortOptions,
  sortValue,
  onSortChange,
  extraFilters,
  filterPanel,
  query,
  renderCard,
  renderSkeleton,
  emptyTitle,
  emptyDescription,
  endMessage,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  visibility: ItemVisibility;
  onVisibilityChange: (value: ItemVisibility) => void;
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchAriaLabel: string;
  sortOptions: SectionGridSortOption[];
  sortValue: string;
  onSortChange: (value: string) => void;
  extraFilters?: ReactNode;
  filterPanel?: ReactNode;
  query: InfiniteQueryLike<TData>;
  renderCard: (item: TData) => ReactNode;
  renderSkeleton: () => ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  endMessage: string;
}) {
  const cards = useMemo(
    () => query.data?.pages.flatMap((page) => page.data.map(renderCard)) ?? [],
    [query.data, renderCard]
  );
  const pagesLength = query.data?.pages.length ?? 0;
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevPagesLengthRef = useRef(pagesLength);

  // When the query key changes (search/sort/visibility), keepPreviousData
  // briefly shows the old pages, then the new first page replaces them and the
  // count drops. Reset scroll to the top so the new results start from the
  // beginning, not a stale scrollTop left over from the previous ordering.
  useEffect(() => {
    if (pagesLength < prevPagesLengthRef.current) {
      const container = scrollRef.current;
      if (container) container.scrollTop = 0;
    }
    prevPagesLengthRef.current = pagesLength;
  }, [pagesLength]);

  return (
    <section
      data-slot='collection'
      className='overflow-hidden rounded-xl border border-border/70 bg-card/40'>
      <div className='grid grid-cols-[1fr_auto] items-center gap-3 border-b border-border/60 p-4 sm:flex sm:justify-between'>
        <div className='flex min-w-0 items-center gap-3'>
          <div className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
            <Icon className='size-5' />
          </div>
          <div className='min-w-0'>
            <h2 className='truncate text-lg font-semibold tracking-tight'>
              {title}
            </h2>
          </div>
        </div>
        <div className='contents sm:flex sm:items-center sm:gap-2'>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={async () => {
              await query.refetch();
            }}
            disabled={query.isFetching}
            aria-label={t`Refresh ${title}`}>
            <RefreshCw
              className={cn('size-4', query.isFetching && 'animate-spin')}
            />
            {t`Refresh`}
          </Button>
          <VisibilityFilter value={visibility} onChange={onVisibilityChange} />
        </div>
      </div>

      <div className='flex flex-col flex-wrap gap-3 p-4 sm:flex-row sm:items-center sm:justify-between'>
        <div className='relative w-full sm:max-w-80'>
          <Search className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
          <Input
            aria-label={searchAriaLabel}
            className='pl-9'
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={searchPlaceholder}
            value={searchValue}
          />
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          {extraFilters}
          {sortOptions.length === 1 ? (
            <span className='inline-flex items-center gap-1.5 text-xs text-muted-foreground'>
              <ArrowDownWideNarrow aria-hidden className='size-4' />
              {sortOptions[0]?.label}
            </span>
          ) : (
            <div
              aria-label={title}
              className='flex min-w-0 flex-wrap items-center gap-1 self-start rounded-lg border border-border/60 bg-background/50 p-1 sm:self-auto'
              role='tablist'>
              {sortOptions.map((option) => (
                <button
                  aria-selected={sortValue === option.value}
                  className={cn(
                    'min-h-11 rounded-md px-3 py-1 text-sm font-medium transition-colors sm:min-h-0',
                    sortValue === option.value
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  key={option.value}
                  onClick={() => onSortChange(option.value)}
                  role='tab'
                  type='button'>
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className='space-y-4 px-4 pb-4'>
        {filterPanel}
        <div className='min-w-0'>
          {query.isPending ? (
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
              {renderSkeleton()}
            </div>
          ) : query.isError ? (
            <div className='flex min-h-48 flex-col items-center justify-center gap-3 text-center'>
              <TriangleAlert className='size-5 text-destructive' />
              <p className='text-sm font-medium'>
                {t`Something went wrong while loading.`}
              </p>
              <p className='text-sm text-muted-foreground'>
                {query.error?.message}
              </p>
              <Button
                variant='outline'
                onClick={async () => {
                  await query.refetch();
                }}>
                {t`Retry`}
              </Button>
            </div>
          ) : cards.length === 0 ? (
            <div className='flex min-h-48 flex-col items-center justify-center gap-2 text-center'>
              <Icon className='size-8 text-muted-foreground/50' />
              <p className='text-sm font-semibold'>{emptyTitle}</p>
              <p className='text-sm text-muted-foreground'>
                {emptyDescription}
              </p>
            </div>
          ) : (
            <div
              ref={scrollRef}
              className='grid max-h-[70vh] grid-cols-1 items-start gap-4 overflow-y-auto p-1 sm:grid-cols-2 xl:grid-cols-3'>
              {cards}
              {query.hasNextPage ? (
                <div className='col-span-full flex items-center justify-center py-4'>
                  <Button
                    type='button'
                    variant='outline'
                    loading={query.isFetchingNextPage}
                    onClick={async () => {
                      await query.fetchNextPage();
                    }}>
                    {t`Load more`}
                  </Button>
                </div>
              ) : (
                <div className='col-span-full flex items-center justify-center py-4'>
                  <p className='text-sm text-muted-foreground'>{endMessage}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
