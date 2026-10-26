import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';

import { Avatar } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/utils';
import { getUserDisplayLabel } from '@/utils/name';

interface MapPresenceIndicatorProps {
  presentUserIds: string[];
}

export function MapPresenceIndicator({
  presentUserIds,
}: MapPresenceIndicatorProps) {
  const { t } = useLingui();
  const { trpc, auth } = useRouteContext({ from: '/_protected' });

  const {
    data: activeUsers,
    isError,
    isLoading,
  } = useQuery(trpc.user.getByIds.queryOptions({ ids: presentUserIds }));

  const heading = t`People viewing this map`;
  const statusLabel = isError
    ? t`Live presence is unavailable.`
    : isLoading
      ? t`Loading map viewers…`
      : `${heading}: ${activeUsers?.length}`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          aria-label={statusLabel}
          className={cn(
            'inline-flex items-center justify-center gap-1 px-2 text-xs',
            isError && 'border-destructive/60 text-destructive'
          )}
          role='status'>
          <div className='size-1.5 rounded-full bg-linear-to-br from-green-600 to-green-300' />
          <span aria-live='polite'>
            {isError ? '?' : isLoading ? '…' : activeUsers?.length}
          </span>
        </span>
      </TooltipTrigger>
      <TooltipContent className='max-w-64' sideOffset={6}>
        {isError || isLoading ? (
          <span>{statusLabel}</span>
        ) : (
          <div className='grid gap-1.5'>
            <p className='font-semibold'>{heading}</p>
            <ul className='grid'>
              {activeUsers?.map((viewer) => {
                const label = getUserDisplayLabel(viewer);
                return (
                  <li key={viewer.id} className='flex items-center gap-2'>
                    <Avatar
                      src={viewer.image}
                      name={label}
                      className='size-5 text-[10px]'
                    />
                    <span>
                      {label}
                      {viewer.id === auth?.user.id && (
                        <span className='text-lg text-green-400'>*</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
