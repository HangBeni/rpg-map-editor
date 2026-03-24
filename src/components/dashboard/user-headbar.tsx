import { Trans } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { MapPlus, Swords } from 'lucide-react';

import { cn } from '@/utils';

import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';

export default function UserHeadbar({ className }: { className?: string }) {
  return (
    <div className={cn('flex w-full justify-end', className)}>
      <div className='flex items-center gap-2 rounded-full border border-border/70 bg-background/80 p-1'>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label='Play'
              className='rounded-full'
              type='button'
              variant='ghost'
              size='icon'>
              {/*TODO: This should be a dialog for setting the play session, map collection, players, tokens etc.*/}
              <Swords className='size-4' />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>
              <Trans>Play</Trans>
            </p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label='Create new map'
              className='rounded-full'
              type='button'
              variant='ghost'
              size='icon'>
              <Link to='/map/$id' params={{ id: '_new' }}>
                <MapPlus className='size-4' />
              </Link>
            </Button>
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
