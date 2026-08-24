import { useLingui } from '@lingui/react/macro';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { MapViewer } from '@/hooks/use-map-presence';
import { cn } from '@/utils';

interface MapPresenceIndicatorProps {
  isError: boolean;
  isLoading: boolean;
  viewers: MapViewer[];
}

export function MapPresenceIndicator({
  isError,
  isLoading,
  viewers,
}: MapPresenceIndicatorProps) {
  const { t } = useLingui();
  const heading = t`People viewing this map`;
  const statusLabel = isError
    ? t`Live presence is unavailable.`
    : isLoading
      ? t`Loading map viewers…`
      : `${heading}: ${viewers.length}`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          aria-label={statusLabel}
          className={cn(
            'inline-flex items-center justify-center gap-1 px-2 text-xs',
            isError && 'border-rose-500/60 text-rose-300'
          )}
          role='status'>
          <div className='size-1.5 rounded-full bg-linear-to-br from-green-600 to-green-300' />
          <span aria-live='polite'>
            {isError ? '?' : isLoading ? '…' : viewers.length}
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
              {viewers.map((viewer) => (
                <li key={viewer.userId}>
                  {viewer.username}
                  {viewer.isCurrentUser ? ` (${t`you`})` : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
