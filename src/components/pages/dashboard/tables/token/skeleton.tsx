import { Skeleton } from '@/components/ui/skeleton';

export function TokenGridSkeleton() {
  return Array.from({ length: 5 }).map((_, index) => (
    <div
      className='pxl-frame flex items-center gap-4 p-4'
      key={`token-skeleton-${index}`}
      aria-hidden>
      <Skeleton className='size-16 shrink-0 min-[375px]:size-20' />
      <div className='min-w-0 flex-1 space-y-2'>
        <Skeleton className='h-5 w-2/3' />
        <Skeleton className='h-5 w-1/2' />
        <Skeleton className='h-3 w-3/4' />
      </div>
    </div>
  ));
}
