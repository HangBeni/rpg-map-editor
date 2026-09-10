import { t } from '@lingui/core/macro';
import { Link } from '@tanstack/react-router';
import { LayersPlus, MapPlus } from 'lucide-react';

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
    <div
      className={cn(
        'flex w-full justify-center sm:w-fit sm:justify-end',
        className
      )}>
      <div className='flex items-center gap-2 rounded-full border border-border/70 bg-background/80 p-1 sm:bg-background'>
        <Tooltip>
          <TooltipTrigger asChild>
            <GameSessionDialog />
          </TooltipTrigger>
          <TooltipContent>
            <p>{t`Play`}</p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              aria-label='Create new token template'
              className={buttonVariants({
                className: 'rounded-full!',
                size: 'icon',
                variant: 'ghost',
              })}
              to='/token/$id'
              params={{
                id: '_new',
              }}>
              <LayersPlus />
            </Link>
          </TooltipTrigger>
          <TooltipContent>
            <p>{t`Create new token template`}</p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              aria-label='Create new map'
              className={buttonVariants({
                className: 'rounded-full!',
                size: 'icon',
                variant: 'ghost',
              })}
              to='/map/$id'
              params={{
                id: '_new',
              }}>
              <MapPlus />
            </Link>
          </TooltipTrigger>
          <TooltipContent>
            <p>{t`Create new map`}</p>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
