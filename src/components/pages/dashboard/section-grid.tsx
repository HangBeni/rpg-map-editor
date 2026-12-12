import { t } from '@lingui/core/macro';
import type { InfiniteData } from '@tanstack/react-query';
import {
  ArrowDownWideNarrow,
  RefreshCw,
  Search,
  TriangleAlert,
} from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { useMemo } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  return (
    <section
      aria-label={title}
      aria-busy={query.isFetching}
      className='min-w-0 space-y-5'>
      <div className='flex flex-wrap items-center gap-3'>
        <div className='flex min-w-0 grow basis-full items-center gap-2 sm:basis-72'>
          <div className='relative min-w-0 flex-1'>
            <Search
              aria-hidden
              className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground'
            />
            <Input
              type='search'
              aria-label={searchAriaLabel}
              className='h-11 pl-9 sm:h-10'
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={searchAriaLabel}
              title={searchPlaceholder}
              value={searchValue}
            />
          </div>
          <Button
            type='button'
            variant='ghost'
            size='icon'
            className='size-11 sm:size-10'
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            title={t`Refresh ${title}`}
            aria-label={t`Refresh ${title}`}>
            <RefreshCw
              className={cn(
                'size-4',
                query.isFetching && 'motion-safe:animate-spin'
              )}
            />
          </Button>
        </div>
        <VisibilityFilter value={visibility} onChange={onVisibilityChange} />
        <div className='flex w-full min-w-0 flex-wrap items-center justify-between gap-3 sm:w-auto'>
          {extraFilters}
          {sortOptions.length === 1 ? (
            <span className='inline-flex items-center gap-1.5 text-sm text-muted-foreground'>
              <ArrowDownWideNarrow aria-hidden className='size-4' />
              {sortOptions[0]?.label}
            </span>
          ) : (
            <Select value={sortValue} onValueChange={onSortChange}>
              <SelectTrigger
                aria-label={t`Sort by`}
                className='min-h-11 gap-2 max-sm:grow sm:min-h-10'>
                <ArrowDownWideNarrow
                  className='hidden min-[360px]:block'
                  aria-hidden
                />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sortOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>
      {filterPanel}
      <div className='grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'>
        {query.isPending ? (
          renderSkeleton()
        ) : query.isError ? (
          <div
            role='alert'
            className='col-span-full flex min-h-48 flex-col items-center justify-center gap-3 text-center'>
            <TriangleAlert className='size-5 text-destructive' />
            <p className='text-sm font-medium'>
              {t`Something went wrong while loading.`}
            </p>
            <p className='max-w-full text-sm wrap-anywhere text-muted-foreground'>
              {query.error?.message}
            </p>
            <Button variant='outline' onClick={() => query.refetch()}>
              {t`Retry`}
            </Button>
          </div>
        ) : cards.length === 0 ? (
          <div
            role='status'
            className='col-span-full flex min-h-48 flex-col items-center justify-center gap-2 border border-dashed p-5 text-center'>
            <Icon className='size-8 text-muted-foreground' />
            <p className='text-lg font-semibold'>{emptyTitle}</p>
            <p className='text-sm text-muted-foreground'>{emptyDescription}</p>
          </div>
        ) : (
          <>
            {cards}
            {query.hasNextPage ? (
              <Button
                className='col-span-full my-2 min-h-11 justify-self-center'
                type='button'
                variant='outline'
                loading={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}>
                {t`Load more`}
              </Button>
            ) : (query.data?.pages.length ?? 0) > 1 ? (
              <p className='col-span-full py-3 text-center text-sm text-muted-foreground'>
                {endMessage}
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
