import { Skeleton } from '@/components/ui/skeleton';

export function MapGridSkeleton() {
  return Array.from({ length: 5 }).map((_, index) => (
    <div className='pxl-frame' key={`map-skeleton-${index}`} aria-hidden>
      <Skeleton className='aspect-video w-full rounded-none' />
      <div className='space-y-2 p-3'>
        <Skeleton className='h-5 w-2/3' />
        <Skeleton className='h-4 w-1/2' />
      </div>
    </div>
  ));
}
