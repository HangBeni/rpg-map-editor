import { Trans } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { MapPlus } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/utils';

import GameSessionDialog from './game-session-dialog';

export default function ActionGroup({ className }: { className?: string }) {
  return (
    <div className={cn('flex w-full justify-end', className)}>
      <div className='flex items-center gap-2 rounded-full border border-border/70 bg-background/80 sm:bg-background p-1'>
        <Tooltip>
          <TooltipTrigger asChild>
            <GameSessionDialog />
          </TooltipTrigger>
          <TooltipContent>
            <p>
              <Trans>Play</Trans>
            </p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              aria-label='Create new map'
              className={buttonVariants({
                className: 'rounded-full',
                size: 'icon',
                variant: 'ghost',
              })}
              to='/map/$id'
              params={{ id: '_new' }}>
              <MapPlus className='size-4' />
            </Link>
          </TooltipTrigger>
          <TooltipContent>
            <p>
              <Trans>Create new map</Trans>
            </p>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
