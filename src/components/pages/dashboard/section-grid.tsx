import { t } from '@lingui/core/macro';
import type { InfiniteData } from '@tanstack/react-query';
import { RefreshCw, Search, TriangleAlert } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { useCallback, useEffect, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader } from '@/components/ui/loader';
import { cn } from '@/utils';
import type { ItemVisibility } from '@/utils/schemas/browsing';

import { VisibilityFilter } from './visibility-filter';

const LOAD_MORE_THRESHOLD = 800;

export type SectionGridSortOption = { value: string; label: string };

// Structural subset of a TanStack Query infinite result, loose enough to
// accept tRPC infinite queries while still inferring the row type from `data`.
type InfiniteQueryLike<TData> = {
  data?: InfiniteData<{ data: TData[] }>;
  isPending: boolean;
  isError: boolean;
  error: { message?: string } | null;
  isFetching: boolean;
  hasNextPage?: boolean;
  fetchNextPage: () => Promise<unknown>;
  refetch: () => Promise<unknown>;
};

export function SectionGrid<TData>({
  icon: Icon,
  title,
  subtitle,
  count,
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
  query,
  renderCard,
  renderSkeleton,
  emptyTitle,
  emptyDescription,
  endMessage,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  count: number;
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
  query: InfiniteQueryLike<TData>;
  renderCard: (item: TData) => ReactNode;
  renderSkeleton: () => ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  endMessage: string;
}) {
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  const pagesLength = query.data?.pages.length ?? 0;
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevPagesLengthRef = useRef(pagesLength);

  const fetchMoreOnBottomReached = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;
    const { scrollHeight, scrollTop, clientHeight } = container;
    const distanceToBottom = scrollHeight - scrollTop - clientHeight;
    if (
      distanceToBottom < LOAD_MORE_THRESHOLD &&
      !query.isFetching &&
      query.hasNextPage
    ) {
      void query.fetchNextPage();
    }
  }, [query]);

  // When the query key changes, keepPreviousData briefly shows the old pages,
  // then the new first page replaces them and the count drops. Reset scroll to
  // the top so the distance-to-bottom measurement starts clean, not from a
  // stale scrollTop left over from the previous ordering.
  useEffect(() => {
    if (pagesLength < prevPagesLengthRef.current) {
      const container = scrollRef.current;
      if (container) container.scrollTop = 0;
    }
    prevPagesLengthRef.current = pagesLength;
  }, [pagesLength]);

  // Auto-fill on initial load and after each page loads. Deferred a frame so
  // the container's dimensions are settled before measuring.
  useEffect(() => {
    if (query.isPending || rows.length === 0) return;
    const frame = requestAnimationFrame(() => fetchMoreOnBottomReached());
    return () => cancelAnimationFrame(frame);
  }, [fetchMoreOnBottomReached, query.isPending, rows.length]);

  return (
    <section
      data-slot='collection'
      className='overflow-hidden rounded-xl border border-border/70 bg-card/40'>
      <div className='flex flex-col flex-wrap gap-3 border-b border-border/60 p-4 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex min-w-0 items-center gap-3'>
          <div className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
            <Icon className='size-5' />
          </div>
          <div className='min-w-0'>
            <div className='flex items-center gap-2'>
              <h2 className='truncate text-lg font-semibold tracking-tight'>
                {title}
              </h2>
              <span className='rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground tabular-nums'>
                {count}
              </span>
            </div>
            <p className='truncate text-sm text-muted-foreground'>{subtitle}</p>
          </div>
        </div>
        <div className='flex items-center gap-2'>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() => void query.refetch()}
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
        </div>
      </div>

      <div className='px-4 pb-4'>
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
            <Button variant='outline' onClick={() => void query.refetch()}>
              {t`Retry`}
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className='flex min-h-48 flex-col items-center justify-center gap-2 text-center'>
            <Icon className='size-8 text-muted-foreground/50' />
            <p className='text-sm font-semibold'>{emptyTitle}</p>
            <p className='text-sm text-muted-foreground'>{emptyDescription}</p>
          </div>
        ) : (
          <div
            onScroll={fetchMoreOnBottomReached}
            ref={scrollRef}
            className='grid max-h-[70vh] grid-cols-1 gap-4 overflow-y-auto p-1 sm:grid-cols-2 xl:grid-cols-3'>
            {rows.map((item) => renderCard(item))}
            {query.hasNextPage ? (
              <div className='flex items-center justify-center py-4'>
                <Loader />
              </div>
            ) : (
              <div className='col-span-full flex items-center justify-center py-4'>
                <p className='text-sm text-muted-foreground'>{endMessage}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
