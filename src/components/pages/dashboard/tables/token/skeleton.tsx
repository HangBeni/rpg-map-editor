import { Skeleton } from '@/components/ui/skeleton';

export function TokenGridSkeleton() {
  return Array.from({ length: 5 }).map((_, index) => (
    <div
      className='rounded-lg border border-border/50 bg-card/80 p-4 shadow-xs'
      key={`token-skeleton-${index}`}>
      <div className='flex items-start gap-3'>
        <Skeleton className='size-12 rounded-md' />
        <div className='min-w-0 flex-1 space-y-2'>
          <Skeleton className='h-4 w-32' />
          <Skeleton className='h-3 w-48' />
        </div>
      </div>
      <Skeleton className='mt-5 h-12 rounded-lg' />
      <Skeleton className='mt-4 h-3 w-40' />
    </div>
  ));
}
