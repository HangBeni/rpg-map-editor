import { Skeleton } from '@/components/ui/skeleton';

export function MapGridSkeleton() {
  return Array.from({ length: 5 }).map((_, index) => (
    <div
      className='rounded-lg border border-border/50 bg-card/80 p-4 shadow-xs'
      key={`map-skeleton-${index}`}>
      <Skeleton className='mb-4 aspect-square w-full rounded-md' />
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
